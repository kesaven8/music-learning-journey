package app.cadence.pianostudio;

import android.app.Activity;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "Studio")
public class StudioPlugin extends Plugin {
    private OutputStream destination;
    private AudioFocusRequest focus;
    private MidiDevice keyboard;
    private MidiOutputPort port;
    private MidiManager midiManager;
    private final MidiManager.DeviceCallback midiDevices = new MidiManager.DeviceCallback() {
        @Override public void onDeviceRemoved(MidiDeviceInfo device) {
            if (keyboard == null || keyboard.getInfo().getId() != device.getId()) return;
            disconnectMidi();
            JSObject event = new JSObject();
            event.put("removed", true);
            notifyListeners("midi", event);
        }
    };

    private void disconnectMidi() {
        try {
            if (port != null) port.close();
            if (keyboard != null) keyboard.close();
        } catch (IOException ignored) {}
        port = null;
        keyboard = null;
    }

    @PluginMethod
    public void connectMidi(PluginCall call) {
        MidiManager manager = getContext().getSystemService(MidiManager.class);
        if (manager == null) {
            call.reject("MIDI unavailable on this device");
            return;
        }
        if (midiManager == null) {
            midiManager = manager;
            manager.registerDeviceCallback(midiDevices, new Handler(Looper.getMainLooper()));
        }
        disconnectMidi();
        for (MidiDeviceInfo device : manager.getDevices()) {
            if (device.getOutputPortCount() == 0) continue;
            manager.openDevice(device, opened -> {
                keyboard = opened;
                port = opened == null ? null : opened.openOutputPort(0);
                if (port == null) {
                    disconnectMidi();
                    call.reject("Unable to open MIDI keyboard");
                    return;
                }
                port.connect(new MidiReceiver() {
                    private final MidiNotes notes = new MidiNotes(this::sendNote);
                    private void sendNote(int status, int pitch, int velocity) {
                        JSObject event = new JSObject();
                        event.put("status", status);
                        event.put("n", pitch);
                        event.put("v", velocity);
                        StudioPlugin.this.notifyListeners("midi", event);
                    }
                    @Override public void onSend(byte[] data, int offset, int count, long timestamp) {
                        notes.accept(data, offset, count);
                    }
                });
                JSObject result = new JSObject();
                result.put("name", device.getProperties().getString(MidiDeviceInfo.PROPERTY_NAME, "MIDI connected"));
                call.resolve(result);
            }, new Handler(Looper.getMainLooper()));
            return;
        }
        call.reject("Connect a USB MIDI keyboard and retry");
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null) return;
        JSObject event = new JSObject();
        event.put("text", text);
        notifyListeners("sharedText", event, true);
        intent.removeExtra(Intent.EXTRA_TEXT);
    }

    @PluginMethod
    public void openVideo(PluginCall call) {
        String id = call.getString("id", "");
        if (!id.matches("[a-zA-Z0-9_-]{11}")) {
            call.reject("Invalid video ID");
            return;
        }
        Intent view = new Intent(Intent.ACTION_VIEW,
            android.net.Uri.parse("https://www.youtube.com/watch?v=" + id));
        try {
            getActivity().startActivity(view.setPackage("com.google.android.youtube"));
        } catch (android.content.ActivityNotFoundException missing) {
            try {
                getActivity().startActivity(view.setPackage(null));
            } catch (android.content.ActivityNotFoundException unavailable) {
                call.reject("Install YouTube or a browser to open this video.");
                return;
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void create(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/octet-stream")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        startActivityForResult(call, intent, "selected");
    }

    @ActivityCallback
    private void selected(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Save canceled");
            return;
        }
        try {
            destination = getContext().getContentResolver().openOutputStream(result.getData().getData());
            if (destination == null) throw new IOException();
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open the selected file", e);
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        try {
            if (destination == null) throw new IOException();
            destination.write(Base64.decode(call.getString("chunk"), Base64.DEFAULT));
            if (call.getBoolean("last", false)) close();
            call.resolve();
        } catch (Exception e) {
            try { close(); } catch (IOException ignored) {}
            call.reject("Export failed. Check free space and retry.", e);
        }
    }

    private void close() throws IOException {
        OutputStream stream = destination;
        destination = null;
        if (stream != null) stream.close();
    }

    @Override
    protected void handleOnDestroy() {
        if (midiManager != null) midiManager.unregisterDeviceCallback(midiDevices);
        disconnectMidi();
        try { close(); } catch (IOException ignored) {}
        if (focus != null) getContext().getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
    }

    @PluginMethod
    public void playback(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            int flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
            AudioManager manager = getContext().getSystemService(AudioManager.class);
            if (call.getBoolean("active", false)) {
                if (focus == null) {
                    focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build())
                        .setOnAudioFocusChangeListener(change -> {
                            if (change < 0) bridge.triggerWindowJSEvent("cadencepause");
                        }).build();
                    if (manager.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                        focus = null;
                        bridge.triggerWindowJSEvent("cadencepause");
                    }
                }
                getActivity().getWindow().addFlags(flag);
            } else {
                getActivity().getWindow().clearFlags(flag);
                if (focus != null) manager.abandonAudioFocusRequest(focus);
                focus = null;
            }
            call.resolve();
        });
    }
}

package app.cadence.pianostudio;

/** Preserve channel running status across USB packets and ignore clock bytes. */
final class MidiNotes {
    interface Listener {
        void onNote(int status, int pitch, int velocity);
    }

    private final Listener listener;
    private int status;
    private int pitch = -1;

    MidiNotes(Listener listener) {
        this.listener = listener;
    }

    void accept(byte[] bytes, int offset, int count) {
        for (int i = offset; i < offset + count; i++) {
            int value = bytes[i] & 255;
            if (value >= 248) continue;
            if (value >= 128) {
                status = value;
                pitch = -1;
            } else if ((status & 240) == 128 || (status & 240) == 144) {
                if (pitch < 0) {
                    pitch = value;
                } else {
                    listener.onNote(status, pitch, value);
                    pitch = -1;
                }
            }
        }
    }
}

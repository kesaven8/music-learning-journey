package app.cadence.pianostudio;

import java.util.ArrayList;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.assertEquals;

public class MidiNotesTest {
    @Test
    public void decodesSplitMessagesWithRunningStatusAndRealtimeClock() {
        List<String> events = new ArrayList<>();
        MidiNotes notes = new MidiNotes((type, n, v) -> events.add(type + "/" + n + "/" + v));
        notes.accept(new byte[]{0, (byte) 0x93, 60}, 1, 2);
        notes.accept(new byte[]{91, 62, (byte) 0xf8, 0}, 0, 4);
        notes.accept(new byte[]{(byte) 0xb3, 1, 30, (byte) 0x83, 60, 0}, 0, 6);
        assertEquals(List.of("147/60/91", "147/62/0", "131/60/0"), events);
    }
}

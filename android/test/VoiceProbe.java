package cn.mayuan.probe;

import android.app.Activity;
import android.app.Instrumentation;
import android.os.Bundle;
import android.os.SystemClock;

import cn.mayuan.notes.SpeechDecoder;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Instrumentation-only client, packaged in a separate test APK with probe.pcm. */
public final class VoiceProbe extends Instrumentation {
    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        long startMs = SystemClock.elapsedRealtime();
        int result = Activity.RESULT_CANCELED;
        Bundle out = new Bundle();
        try (InputStream src = new BufferedInputStream(getContext().getAssets().open("probe.pcm"));
                SpeechDecoder decoder = new SpeechDecoder(getTargetContext())) {
            long loaded = SystemClock.elapsedRealtime();
            out.putLong("loadMs", loaded - startMs);
            short[] frame = new short[SpeechDecoder.SAMPLE_RATE / 10];
            int offset = 0, changes = 0;
            long total = 0;
            String previous = "";
            for (;;) {
                int lo = src.read();
                if (lo >= 0) {
                    int hi = src.read();
                    if (hi < 0) throw new IOException("Truncated PCM16 input");
                    frame[offset++] = (short) (lo | (hi << 8));
                }
                if (offset == frame.length || (lo < 0 && offset != 0)) {
                    String partial = decoder.accept(frame, offset);
                    if (!partial.isEmpty() && !partial.equals(previous)) changes++;
                    previous = partial;
                    total += offset;
                    offset = 0;
                }
                if (lo < 0) break;
            }
            String transcript = decoder.finish();
            out.putString("transcript", transcript);
            out.putInt("partialCount", changes);
            out.putLong("audioMs", total * 1000L / SpeechDecoder.SAMPLE_RATE);
            out.putLong("decodeMs", SystemClock.elapsedRealtime() - loaded);
            if (transcript.isEmpty()) throw new IOException("No speech decoded");
            result = Activity.RESULT_OK;
        } catch (Throwable failure) {
            out.putString("error", android.util.Log.getStackTraceString(failure));
        } finally {
            out.putLong("elapsedMs", SystemClock.elapsedRealtime() - startMs);
            finish(result, out);
        }
    }
}

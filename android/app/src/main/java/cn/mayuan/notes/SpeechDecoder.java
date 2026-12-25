package cn.mayuan.notes;

import android.content.Context;
import android.content.res.AssetManager;

import org.json.JSONException;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.regex.Pattern;

/** Single-threaded stream of mono little-endian PCM16 samples, without any audio storage. */
public final class SpeechDecoder implements AutoCloseable {
    public static final int SAMPLE_RATE = 16000;
    private static final Pattern WORD_BREAK = Pattern.compile(
            "(?<=[\\u3400-\\u9fff])\\s+|\\s+(?=[\\u3400-\\u9fff])");
    private final StringBuilder committed = new StringBuilder();
    private final Model model;
    private final boolean ownsModel;
    private final Recognizer recognizer;
    private String last = "";
    private boolean finished;
    private boolean closed;

    /** Open a standalone stream. Model loading and decoding must run off the main thread. */
    public SpeechDecoder(Context context) throws IOException {
        this(loadModel(context), true);
    }

    SpeechDecoder(Model shared) throws IOException {
        this(shared, false);
    }

    private SpeechDecoder(Model source, boolean own) throws IOException {
        model = source;
        ownsModel = own;
        try {
            recognizer = new Recognizer(model, SAMPLE_RATE);
        } catch (IOException | RuntimeException | LinkageError | OutOfMemoryError e) {
            if (own) model.close();
            throw e;
        }
    }

    /** count is a number of 16-bit samples, not bytes. Return the whole answer so far. */
    public String accept(short[] samples, int count) throws IOException {
        if (closed || finished) throw new IllegalStateException("Decoder is closed");
        if (count < 0 || count > samples.length) throw new IllegalArgumentException("Invalid size");
        if (count == 0) return last;
        if (recognizer.acceptWaveForm(samples, count)) {
            append(extract(recognizer.getResult(), "text"));
            last = committed.toString();
        } else {
            String partial = extract(recognizer.getPartialResult(), "partial");
            last = partial.isEmpty() ? committed.toString()
                    : (committed.length() == 0 ? partial : committed + "，" + partial);
        }
        return last;
    }

    public String finish() throws IOException {
        if (closed) throw new IllegalStateException("Decoder is closed");
        if (!finished) {
            append(extract(recognizer.getFinalResult(), "text"));
            last = committed.toString();
            finished = true;
        }
        return last;
    }

    private static String extract(String json, String key) throws IOException {
        if (json == null) throw new IOException("Missing result");
        try {
            String text = new JSONObject(json).getString(key).trim();
            return WORD_BREAK.matcher(text).replaceAll("");
        } catch (JSONException invalid) {
            throw new IOException("Unexpected result format", invalid);
        }
    }

    private void append(String text) {
        if (text.isEmpty()) return;
        if (committed.length() != 0) committed.append('，');
        committed.append(text);
    }

    @Override public void close() {
        if (closed) return;
        closed = true;
        try {
            recognizer.close();
        } finally {
            if (ownsModel) model.close();
        }
    }

    // Vosk reads a directory tree. The marker is written last so interrupted installs
    // are retried, and is tied to the installed APK to refresh changed model files.
    static synchronized Model loadModel(Context context) throws IOException {
        File dir = new File(context.getNoBackupFilesDir(), "asr");
        File apk = new File(context.getApplicationInfo().sourceDir);
        File ready = new File(dir, ".ok-" + apk.lastModified() + "-" + apk.length());
        if (!ready.isFile() || !new File(dir, "am/final.mdl").isFile()) {
            copyTree(context.getAssets(), "asr", dir, new byte[65536]);
            if (!new File(dir, "am/final.mdl").isFile()) throw new IOException("Missing speech model");
            if (!ready.isFile() && !ready.createNewFile()) throw new IOException("Model not installed");
        }
        try {
            return new Model(dir.getAbsolutePath());
        } catch (IOException failure) {
            ready.delete();
            throw failure;
        }
    }

    private static void copyTree(AssetManager assets, String path, File dest, byte[] buffer)
            throws IOException {
        String[] children = assets.list(path);
        if (children == null) throw new IOException("Missing assets");
        if (children.length == 0) {
            try (InputStream input = assets.open(path, AssetManager.ACCESS_STREAMING);
                    FileOutputStream output = new FileOutputStream(dest)) {
                int n;
                while ((n = input.read(buffer)) != -1) output.write(buffer, 0, n);
            }
            return;
        }
        if (!dest.isDirectory() && !dest.mkdirs()) throw new IOException("Model folder unavailable");
        for (String name : children) {
            if (name.equals(".") || name.equals("..") || name.contains("/")) {
                throw new IOException("Invalid asset name");
            }
            copyTree(assets, path + "/" + name, new File(dest, name), buffer);
        }
    }
}

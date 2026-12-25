package cn.mayuan.notes;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;

import org.vosk.Model;

import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** Activity-owned microphone. All public operations and JS deliveries run on the main thread. */
final class VoiceController {
    interface Listener {
        void event(String token, String status, String text);
    }

    static final int PERMISSION = 57;
    private static final String AUDIO = Manifest.permission.RECORD_AUDIO;
    private static final String PERMISSION_HINT = "未获得麦克风权限，请重试或在系统设置中允许马原手记录音";
    private final Activity activity;
    private final Listener listener;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Model model; // Exclusively owned by worker, shared only across successive recognizers.
    private Session current;
    private boolean resumed;
    private boolean asking;
    private boolean closed;

    VoiceController(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
    }

    void start(String token) {
        if (closed || token == null || token.isEmpty()) return;
        if (!resumed || asking) {
            listener.event(token, "error", "请回到题目后再开始录音");
            return;
        }
        if (current != null) {
            if (current.token.equals(token)) return;
            cancel(current.token);
        }
        current = new Session(token);
        if (activity.checkSelfPermission(AUDIO) != PackageManager.PERMISSION_GRANTED) {
            asking = true;
            listener.event(token, "loading", "请允许使用麦克风");
            try {
                activity.requestPermissions(new String[]{AUDIO}, PERMISSION);
            } catch (RuntimeException unavailable) {
                permissionResult(false);
            }
        } else {
            begin();
        }
    }

    void permissionResult(boolean granted) {
        asking = false;
        if (closed || current == null || current.started) return;
        if (!granted || activity.checkSelfPermission(AUDIO) != PackageManager.PERMISSION_GRANTED) {
            String token = current.token;
            current = null;
            listener.event(token, "error", PERMISSION_HINT);
        } else if (resumed) {
            begin();
        }
        // Some devices deliver the result before onResume. Do not start until foreground.
    }

    private void begin() {
        final Session session = current;
        session.started = true;
        listener.event(session.token, "loading", "正在准备离线识别");
        worker.execute(new Runnable() {
            @Override public void run() { recognize(session); }
        });
    }

    void stop(String token) {
        if (current == null || !current.token.equals(token)) return;
        if (!current.started) {
            current = null;
            listener.event(token, "final", "");
        } else {
            current.halt();
        }
    }

    void cancel(String token) {
        if (current == null || !current.token.equals(token)) return;
        current.cancelled = true;
        current.halt();
        current = null;
    }

    void pageLeft() {
        if (current != null) cancel(current.token);
    }

    void resume() {
        resumed = true;
        if (!asking && current != null && !current.started) {
            permissionResult(true);
        }
    }

    void pause() {
        resumed = false;
        // A runtime permission prompt also pauses the activity. No recorder exists then.
        if (current != null && current.started && !current.stopping) {
            String token = current.token;
            cancel(token);
            listener.event(token, "error", "离开页面已停止录音，回到题目后可重新开始");
        }
    }

    void releaseModel() {
        worker.execute(new Runnable() {
            @Override public void run() {
                if (model != null) {
                    model.close();
                    model = null;
                }
            }
        });
    }

    void destroy() {
        closed = true;
        pageLeft();
        releaseModel();
        worker.shutdown();
    }

    private void post(final Session owner, final String status, final String text) {
        ui.post(new Runnable() {
            @Override public void run() {
                if (closed || owner != current || owner.cancelled) return;
                if ("error".equals(status) || "final".equals(status)) current = null;
                else if (owner.stopping) return;
                listener.event(owner.token, status, text);
            }
        });
    }

    private void recognize(Session s) {
        if (s.cancelled) return;
        String failure = "离线语音模型加载失败，请检查手机可用空间后重试";
        try {
            if (s.stopping) {
                post(s, "final", "");
                return;
            }
            if (model == null) model = SpeechDecoder.loadModel(activity.getApplicationContext());
            if (s.stopping) {
                post(s, "final", "");
                return;
            }
            try (SpeechDecoder decoder = new SpeechDecoder(model)) {
                failure = "无法使用麦克风，请检查权限或关闭其他录音应用";
                if (!s.listen()) {
                    post(s, "final", "");
                    return;
                }
                post(s, "listening", "");
                String partial = "";
                // Drain already captured samples on stop, discard them immediately on cancel.
                while (!s.cancelled && (!s.done || !s.frames.isEmpty())) {
                    short[] frame = s.frames.poll(100, TimeUnit.MILLISECONDS);
                    if (frame == null) continue;
                    failure = "语音识别中断，请重新开始";
                    String result = decoder.accept(frame, frame.length);
                    if (!result.equals(partial)) {
                        partial = result;
                        post(s, "partial", partial);
                    }
                }
                if (s.cancelled) return;
                if (s.problem != null) post(s, "error", s.problem);
                else post(s, "final", decoder.finish());
            }
        } catch (SecurityException denied) {
            post(s, "error", PERMISSION_HINT);
        } catch (LinkageError unavailable) {
            post(s, "error", "此设备无法加载离线语音组件，仍可输入文字");
        } catch (OutOfMemoryError lowMemory) {
            post(s, "error", "手机可用内存不足，请关闭其他应用再试");
        } catch (IOException | RuntimeException | InterruptedException failed) {
            post(s, "error", failure);
        } finally {
            s.dispose();
        }
    }

    /** Read on a separate thread so an expensive decoder endpoint cannot drop the next sentence. */
    private static final class Session implements Runnable {
        private static final int RATE = SpeechDecoder.SAMPLE_RATE;
        private static final int MONO = AudioFormat.CHANNEL_IN_MONO;
        private static final int PCM = AudioFormat.ENCODING_PCM_16BIT;
        final String token;
        final ArrayBlockingQueue<short[]> frames = new ArrayBlockingQueue<>(80);
        boolean started;
        volatile boolean stopping;
        volatile boolean cancelled;
        volatile boolean done;
        volatile String problem;
        private AudioRecord recorder;
        private Thread capture;

        Session(String token) { this.token = token; }

        @SuppressLint("MissingPermission")
        boolean listen() throws IOException {
            if (stopping) return false;
            int minimum = AudioRecord.getMinBufferSize(RATE, MONO, PCM);
            if (minimum <= 0) throw new IOException("No PCM16 input");
            AudioRecord input = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    RATE, MONO, PCM, Math.max(2 * minimum, RATE));
            synchronized (this) {
                recorder = input;
                if (stopping) return false;
                if (recorder.getState() != AudioRecord.STATE_INITIALIZED) throw new IOException();
                recorder.startRecording();
                if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) throw new IOException();
                capture = new Thread(this, "MayuanNotesMic");
                capture.start();
                return true;
            }
        }

        @Override public void run() {
            try {
                while (!stopping) {
                    short[] block = new short[RATE / 10];
                    int n = recorder.read(block, 0, block.length, AudioRecord.READ_BLOCKING);
                    if (n <= 0) {
                        if (!stopping) problem = "麦克风读取中断，请重试";
                        break;
                    }
                    if (!frames.offer(n == block.length ? block : Arrays.copyOf(block, n))) {
                        problem = "手机暂时无法跟上语速，请分段作答";
                        break;
                    }
                }
            } catch (RuntimeException unavailable) {
                if (!stopping) problem = "录音中断，请检查麦克风后重试";
            } finally {
                halt();
                done = true;
            }
        }

        synchronized void halt() {
            if (stopping) return;
            stopping = true;
            // AudioRecord.stop unblocks any pending read. Only the worker may release it.
            if (recorder != null) {
                try { recorder.stop(); } catch (IllegalStateException ignored) { }
            }
        }

        void dispose() {
            halt();
            if (capture != null) {
                try { capture.join(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            }
            if (recorder != null) recorder.release();
            frames.clear();
        }
    }
}

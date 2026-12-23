package com.kanamaster.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class AutoplayService extends Service {
    interface Observer { void update(JSObject state); }

    private static final String CHANNEL = "kana-autoplay";
    private static final int NOTIFICATION = 2046;
    private static volatile Observer observer;

    static void setObserver(Observer next) { observer = next; }
    static void removeObserver(Observer previous) {
        if (observer == previous) observer = null;
    }

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable next = this::advance;
    private final Runnable timeout = this::speechTimedOut;

    private TextToSpeech engine;
    private File speechFile;
    private MediaPlayer player;
    private boolean playerPrepared;
    private AudioManager audio;
    private AudioOutput audioOutput;
    private AudioFocusRequest focus;
    private boolean ownsFocus;
    private boolean engineReady;
    private boolean engineFailed;
    private MediaSession media;
    private PowerManager.WakeLock wakeLock;
    private JSONArray cards = new JSONArray();
    private String session;
    private int index;
    private String phase = "paused";
    private String error = "";
    private String utterance;
    private boolean korean;
    private int counter;
    private int delayMs;
    private double rate;
    private String voice;
    private boolean loop;
    private boolean readMeaning;

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "암기 카드 자동 재생", NotificationManager.IMPORTANCE_LOW));
        wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "KanaMaster:autoplay");
        wakeLock.setReferenceCounted(false);
        audio = getSystemService(AudioManager.class);
        audioOutput = new AudioOutput(this, this::onAudioRouteChange);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(audioOutput.attributes())
            .setWillPauseWhenDucked(true)
            .setOnAudioFocusChangeListener(change -> { if (change < 0) pause(); }, handler)
            .build();
        media = new MediaSession(this, "Kana Master");
        media.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { resume(); }
            @Override public void onPause() { pause(); }
            @Override public void onStop() { end(); }
            @Override public void onCustomAction(String action, android.os.Bundle extras) {
                if ("stop".equals(action)) end();
            }
            @Override public void onSkipToNext() { move(1); }
            @Override public void onSkipToPrevious() { move(-1); }
        }, handler);
        media.setActive(true);
        engine = new TextToSpeech(this, status -> handler.post(() -> {
            if (engine == null) return;
            engineReady = status == TextToSpeech.SUCCESS;
            engineFailed = !engineReady;
            if (engineReady) {
                engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) {}
                    @Override public void onDone(String id) { handler.post(() -> playSpeech(id)); }
                    @Override public void onError(String id) { handler.post(() -> finishSpeech(id, false)); }
                });
            }
            if ("speaking".equals(phase) && utterance == null) speak(false);
        }));
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        String action = intent.getAction();
        try {
            String raw = intent.getStringExtra("payload");
            JSONObject data = raw == null ? new JSONObject() : new JSONObject(raw);
            if ("start".equals(action)) {
                start(data);
            } else if (session != null && session.equals(data.optString("session", intent.getStringExtra("session")))) {
                switch (action) {
                    case "play": resume(); break;
                    case "pause": pause(); break;
                    case "stop": end(); break;
                    case "previous": move(-1); break;
                    case "next": move(1); break;
                    case "settings":
                        settings(data);
                        if ("waiting".equals(phase)) scheduleAdvance();
                        break;
                    default: break;
                }
            } else if (session == null) stopSelf(startId);
        } catch (JSONException error) {
            end();
        }
        return START_NOT_STICKY;
    }

    private void start(JSONObject data) throws JSONException {
        cancelSpeech();
        audioOutput.cancelCheck();
        session = data.getString("session");
        cards = data.getJSONArray("cards");
        if (cards.length() == 0) { end(); return; }
        index = 0;
        settings(data);
        phase = "speaking";
        startForeground(NOTIFICATION, notification());
        startCard();
    }

    private void settings(JSONObject data) {
        delayMs = Math.max(1000, Math.min(10000, data.optInt("delayMs", 2000)));
        rate = data.optDouble("rate", 0.85);
        voice = data.optString("voice");
        loop = data.optBoolean("loop", true);
        readMeaning = data.optBoolean("readMeaning", true);
    }

    private JSONObject card() { return cards.optJSONObject(index); }
    private boolean playing() { return "speaking".equals(phase) || "waiting".equals(phase); }

    private void startCard() {
        cancelSpeech();
        if (card() == null) { end(); return; }
        if (wakeLock.isHeld()) wakeLock.release();
        wakeLock.acquire(60_000L);
        error = "";
        phase = "speaking";
        if (!ownsFocus) ownsFocus = audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        if (!ownsFocus) {
            error = "다른 앱에서 소리를 재생 중이에요. 잠시 후 다시 시도해 주세요.";
            pause();
            return;
        }
        publish();
        speak(false);
    }

    private void speak(boolean useKorean) {
        handler.removeCallbacks(timeout);
        korean = useKorean;
        if (audioOutput.isChecking()) return;
        if (!engineReady) {
            if (engineFailed) failJapanese();
            else handler.postDelayed(timeout, 15_000L);
            return;
        }
        String text = card().optString(useKorean ? "meaning" : "spoken");
        if (text.isEmpty() && useKorean) { scheduleAdvance(); return; }
        utterance = Integer.toString(++counter);
        Locale locale = useKorean ? Locale.KOREA : Locale.JAPAN;
        if (engine.setLanguage(locale) < TextToSpeech.LANG_AVAILABLE) {
            finishSpeech(utterance, false);
            return;
        }
        if (!useKorean && !voice.isEmpty() && engine.getVoices() != null) {
            for (Voice candidate : engine.getVoices()) {
                if (voice.equals(candidate.getName()) && "ja".equals(candidate.getLocale().getLanguage())) {
                    engine.setVoice(candidate);
                    break;
                }
            }
        }
        engine.setSpeechRate((float) rate);
        try {
            speechFile = File.createTempFile("autoplay-", ".wav", getCacheDir());
            if (engine.synthesizeToFile(text, null, speechFile, utterance) == TextToSpeech.SUCCESS) {
                handler.postDelayed(timeout, 15_000L);
                return;
            }
        } catch (IOException error) {
            // Use the same recovery as a synthesis failure.
        }
        finishSpeech(utterance, false);
    }

    private void playSpeech(String id) {
        if (id == null || !id.equals(utterance) || speechFile == null) return;
        handler.removeCallbacks(timeout);
        // Android routes media buttons using the UID that plays audio. TTS playback
        // would use the voice engine's UID, so play the synthesized file in this app.
        try (FileInputStream input = new FileInputStream(speechFile)) {
            player = new MediaPlayer();
            player.setAudioAttributes(audioOutput.attributes());
            player.setDataSource(input.getFD());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                player.addOnRoutingChangedListener(routing -> {
                    if (routing == player) audioOutput.updatePlayingRoute(routing.getRoutedDevice());
                }, handler);
            }
            player.setOnPreparedListener(prepared -> {
                if (prepared != player) return;
                try {
                    audioOutput.checkBeforePlayback();
                    playerPrepared = true;
                    setSpeechMuted(audioOutput.isChecking());
                    prepared.start();
                } catch (IllegalStateException error) {
                    finishSpeech(id, false);
                }
            });
            player.setOnCompletionListener(completed -> finishSpeech(id, true));
            player.setOnErrorListener((failed, what, extra) -> {
                finishSpeech(id, false);
                return true;
            });
            player.prepareAsync();
            handler.postDelayed(timeout, 15_000L);
        } catch (IOException | RuntimeException error) {
            finishSpeech(id, false);
        }
    }

    private void speechTimedOut() {
        if (utterance != null) finishSpeech(utterance, false);
        else if ("speaking".equals(phase)) failJapanese();
    }

    private void finishSpeech(String id, boolean ok) {
        if (id == null || !id.equals(utterance)) return;
        utterance = null;
        handler.removeCallbacks(timeout);
        releaseSpeechAudio();
        if (ok && audioOutput.isChecking()) return;
        if (!ok) {
            engine.stop();
            if (!korean) { failJapanese(); return; }
            error = "한국어 음성을 사용할 수 없어요.";
        } else if (!korean && readMeaning && !card().optString("meaning").isEmpty()) {
            speak(true);
            return;
        }
        scheduleAdvance();
    }

    private void failJapanese() {
        error = "일본어 음성을 사용할 수 없어요. 기기의 일본어 음성 설정을 확인해 주세요.";
        pause();
    }

    private void scheduleAdvance() {
        phase = "waiting";
        handler.removeCallbacks(next);
        if (!audioOutput.isChecking()) handler.postDelayed(next, delayMs);
        publish();
    }

    private void onAudioRouteChange(AudioOutput.Change change) {
        if (!playing()) return;
        switch (change) {
            case CHECKING:
                handler.removeCallbacks(next);
                setSpeechMuted(true);
                break;
            case SPEAKER:
                pause();
                break;
            case EXTERNAL:
                setSpeechMuted(false);
                if ("waiting".equals(phase)) scheduleAdvance();
                else if (utterance == null) speak(korean);
                break;
        }
    }

    private void setSpeechMuted(boolean muted) {
        if (playerPrepared) {
            float volume = muted ? 0f : 1f;
            player.setVolume(volume, volume);
        }
    }

    private void advance() {
        if (index < cards.length() - 1 || loop) {
            index = (index + 1) % cards.length();
            startCard();
        } else {
            phase = "complete";
            releasePlayback();
            publish();
            stopForeground(STOP_FOREGROUND_DETACH);
        }
    }

    private void pause() {
        if (!playing()) return;
        cancelSpeech();
        phase = "paused";
        releasePlayback();
        publish();
        stopForeground(STOP_FOREGROUND_DETACH);
    }

    private void resume() {
        if (playing() || card() == null) return;
        audioOutput.cancelCheck();
        if ("complete".equals(phase)) index = 0;
        phase = "speaking";
        startForeground(NOTIFICATION, notification());
        startCard();
    }

    private void move(int by) {
        int target = index + by;
        if (target < 0 || target >= cards.length()) return;
        index = target;
        if (playing()) startCard();
        else {
            phase = "paused";
            error = "";
            publish();
        }
    }

    private void cancelSpeech() {
        utterance = null;
        handler.removeCallbacks(timeout);
        handler.removeCallbacks(next);
        if (engine != null) engine.stop();
        releaseSpeechAudio();
    }

    private void releaseSpeechAudio() {
        if (player != null) {
            audioOutput.updatePlayingRoute(null);
            playerPrepared = false;
            player.release();
            player = null;
        }
        if (speechFile != null) {
            speechFile.delete();
            speechFile = null;
        }
    }

    private void releasePlayback() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        if (ownsFocus) {
            audio.abandonAudioFocusRequest(focus);
            ownsFocus = false;
        }
    }

    private void end() {
        cancelSpeech();
        releasePlayback();
        phase = "stopped";
        notifyInterface();
        session = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void notifyInterface() {
        Observer target = observer;
        if (target == null || session == null) return;
        JSObject state = new JSObject();
        state.put("session", session);
        state.put("index", index);
        state.put("phase", phase);
        state.put("error", error);
        target.update(state);
    }

    private void publish() {
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_STOP | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SKIP_TO_NEXT;
        media.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, "Kana Master · 자동 재생")
            .putString(MediaMetadata.METADATA_KEY_ARTIST, card().optString("glyph")).build());
        media.setPlaybackState(new PlaybackState.Builder().setActions(actions)
            .addCustomAction("stop", "종료", android.R.drawable.ic_menu_close_clear_cancel)
            .setState(playing() ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, index, playing() ? 1f : 0f)
            .build());
        getSystemService(NotificationManager.class).notify(NOTIFICATION, notification());
        notifyInterface();
    }

    private Notification notification() {
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent show = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE);
        String toggle = playing() ? "pause" : "play";
        return new Notification.Builder(this, CHANNEL).setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("Kana Master · 자동 재생")
            .setContentText((card() == null ? "" : card().optString("glyph")) + "   " + (index + 1) + " / " + cards.length())
            .setContentIntent(show)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setStyle(new Notification.MediaStyle().setMediaSession(media.getSessionToken()).setShowActionsInCompactView(0, 1))
            .addAction(new Notification.Action.Builder(
                playing() ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                playing() ? "일시정지" : "재생", notificationAction(toggle)).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel, "종료",
                notificationAction("stop")).build())
            .build();
    }

    private PendingIntent notificationAction(String action) {
        Intent intent = new Intent(this, AutoplayService.class).setAction(action).putExtra("session", session);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        int code = "play".equals(action) ? 1 : "pause".equals(action) ? 2 : 3;
        return PendingIntent.getService(this, code, intent, flags);
    }

    @Override public void onTaskRemoved(Intent rootIntent) { end(); }

    @Override
    public void onDestroy() {
        audioOutput.close();
        cancelSpeech();
        releasePlayback();
        phase = "stopped";
        notifyInterface();
        session = null;
        if (engine != null) { engine.shutdown(); engine = null; }
        media.release();
        getSystemService(NotificationManager.class).cancel(NOTIFICATION);
        super.onDestroy();
    }
}

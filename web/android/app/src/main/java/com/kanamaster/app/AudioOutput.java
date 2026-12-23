package com.kanamaster.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import java.util.Collections;
import java.util.List;
import java.util.function.Consumer;

final class AudioOutput {
    enum Change { CHECKING, EXTERNAL, SPEAKER }

    private static final long ROUTE_SETTLE_MS = 1_200;
    private final Context context;
    private final AudioManager audio;
    private final AudioAttributes attributes = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    private final Consumer<Change> onChange;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable settle = this::settleRoute;
    private final BroadcastReceiver receiver;
    private final AudioDeviceCallback devices;
    private AudioDeviceInfo playingRoute;
    private boolean lastPlayedExternally;
    private boolean checking;

    AudioOutput(Context context, Consumer<Change> onChange) {
        this.context = context;
        this.onChange = onChange;
        audio = context.getSystemService(AudioManager.class);
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) checkRoute();
            }
        };
        devices = new AudioDeviceCallback() {
            @Override
            public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) {
                if (playingRoute == null && hasRemainingMediaRoute(removed)) return;
                for (AudioDeviceInfo device : removed) {
                    if (!device.isSink() || !isExternalAudio(device.getType())) continue;
                    if (playingRoute != null && playingRoute.getId() != device.getId()) continue;
                    playingRoute = null;
                    checkRoute();
                    return;
                }
            }
        };
        ContextCompat.registerReceiver(context, receiver,
            new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED);
        audio.registerAudioDeviceCallback(devices, handler);
    }

    AudioAttributes attributes() { return attributes; }
    boolean isChecking() { return checking; }

    void cancelCheck() {
        handler.removeCallbacks(settle);
        checking = false;
        lastPlayedExternally = false;
    }

    void checkBeforePlayback() {
        if (lastPlayedExternally && routesToPhone()) checkRoute();
    }

    void updatePlayingRoute(AudioDeviceInfo route) {
        playingRoute = route;
        if (route == null) return;
        if (lastPlayedExternally && isPhoneAudio(route.getType())) checkRoute();
        lastPlayedExternally = isExternalAudio(route.getType());
    }

    private void checkRoute() {
        if (checking) return;
        checking = true;
        handler.postDelayed(settle, ROUTE_SETTLE_MS);
        onChange.accept(Change.CHECKING);
    }

    private void settleRoute() {
        checking = false;
        onChange.accept(routesToPhone() ? Change.SPEAKER : Change.EXTERNAL);
    }

    private boolean routesToPhone() {
        if (playingRoute != null) return isPhoneAudio(playingRoute.getType());
        List<AudioDeviceInfo> outputs = mediaOutputs();
        if (!outputs.isEmpty()) return outputs.stream().anyMatch(output -> isPhoneAudio(output.getType()));
        // On older Android releases, there is no public media route query between cards.
        for (AudioDeviceInfo output : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            if (isExternalAudio(output.getType())) return false;
        }
        return true;
    }

    private List<AudioDeviceInfo> mediaOutputs() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            ? audio.getAudioDevicesForAttributes(attributes) : Collections.emptyList();
    }

    private boolean hasRemainingMediaRoute(AudioDeviceInfo[] removed) {
        List<AudioDeviceInfo> outputs = mediaOutputs();
        if (outputs.isEmpty()) return false;
        for (AudioDeviceInfo output : outputs) {
            if (isPhoneAudio(output.getType())) return false;
            for (AudioDeviceInfo device : removed) {
                if (output.getId() == device.getId()) return false;
            }
        }
        return true;
    }

    private static boolean isPhoneAudio(int type) {
        return type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER || type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE
            || type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
    }

    private static boolean isExternalAudio(int type) {
        return switch (type) {
            case AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLE_SPEAKER,
                AudioDeviceInfo.TYPE_BLE_BROADCAST, AudioDeviceInfo.TYPE_HEARING_AID -> true;
            default -> false;
        };
    }

    void close() {
        cancelCheck();
        audio.unregisterAudioDeviceCallback(devices);
        context.unregisterReceiver(receiver);
    }
}

package com.kanamaster.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;

final class AudioOutput {
    private final Context context;
    private final AudioManager audio;
    private final BroadcastReceiver receiver;
    private final AudioDeviceCallback devices;

    AudioOutput(Context context, Runnable onDisconnect) {
        this.context = context;
        audio = context.getSystemService(AudioManager.class);
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) onDisconnect.run();
            }
        };
        devices = new AudioDeviceCallback() {
            @Override
            public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) {
                // The routing broadcast can be skipped when no sound is playing between cards.
                for (AudioDeviceInfo device : removed) {
                    if (device.isSink() && isHeadphone(device.getType())) {
                        onDisconnect.run();
                        return;
                    }
                }
            }
        };
        ContextCompat.registerReceiver(context, receiver,
            new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED);
        audio.registerAudioDeviceCallback(devices, new Handler(Looper.getMainLooper()));
    }

    private static boolean isHeadphone(int type) {
        return switch (type) {
            case AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_HEARING_AID -> true;
            default -> false;
        };
    }

    void close() {
        audio.unregisterAudioDeviceCallback(devices);
        context.unregisterReceiver(receiver);
    }
}

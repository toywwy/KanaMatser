package com.kanamaster.app;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "KanaAutoplay")
public class AutoplayPlugin extends Plugin {
    private AudioOutput audioOutput;
    private final AutoplayService.Observer observer = state -> notifyListeners("state", state);

    @Override
    public void load() {
        AutoplayService.setObserver(observer);
        audioOutput = new AudioOutput(getContext(), change -> notifyListeners("audioOutputChanged",
            new JSObject().put("change", change.name().toLowerCase(Locale.ROOT))));
    }

    @Override
    protected void handleOnDestroy() {
        AutoplayService.removeObserver(observer);
        audioOutput.close();
    }

    @PluginMethod
    public void start(PluginCall call) {
        try {
            Intent intent = command(call, "start");
            getContext().startForegroundService(intent);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Unable to start playback", error);
        }
    }

    @PluginMethod
    public void control(PluginCall call) {
        try {
            getContext().startService(command(call, call.getString("action", "")));
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Unable to control playback", error);
        }
    }

    private Intent command(PluginCall call, String action) {
        return new Intent(getContext(), AutoplayService.class)
            .setAction(action)
            .putExtra("payload", call.getData().toString());
    }

    @PluginMethod
    public void setScreenOn(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            getBridge().getWebView().setKeepScreenOn(call.getBoolean("enabled", false));
            call.resolve();
        });
    }
}

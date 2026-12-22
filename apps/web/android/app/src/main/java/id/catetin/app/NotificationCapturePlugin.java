package id.catetin.app;

import android.content.ComponentName;
import android.content.Intent;
import android.service.notification.NotificationListenerService;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridge between the web app and the notification listener (permission, pending items). */
@CapacitorPlugin(name = "NotificationCapture")
public class NotificationCapturePlugin extends Plugin {
    @PluginMethod
    public void status(PluginCall call) {
        boolean enabled = NotificationManagerCompat
            .getEnabledListenerPackages(getContext())
            .contains(getContext().getPackageName());
        if (enabled) {
            // Right after the permission is granted the system may not have bound the service yet.
            try {
                NotificationListenerService.requestRebind(new ComponentName(getContext(), CatetinNotificationListener.class));
            } catch (RuntimeException ignored) {
                // best effort
            }
        }
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        ret.put("lastSeenAt", NotificationStore.lastSeen(getContext()));
        ret.put("lastCapturedAt", NotificationStore.lastCaptured(getContext()));
        ret.put("alerts", NotificationStore.alertsEnabled(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void setAlerts(PluginCall call) {
        NotificationStore.setAlerts(getContext(), Boolean.TRUE.equals(call.getBoolean("enabled", false)));
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void pending(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            ret.put("items", new JSArray(NotificationStore.list(getContext()).toString()));
        } catch (org.json.JSONException e) {
            ret.put("items", new JSArray());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void dismiss(PluginCall call) {
        String id = call.getString("id");
        if (id == null) {
            call.reject("id wajib diisi");
            return;
        }
        NotificationStore.remove(getContext(), id);
        call.resolve();
    }
}

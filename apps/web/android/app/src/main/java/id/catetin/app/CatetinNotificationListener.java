package id.catetin.app;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/** Collects payment notifications from watched finance apps. Nothing leaves the device from here. */
public class CatetinNotificationListener extends NotificationListenerService {
    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || !NotificationStore.WATCHED.contains(sbn.getPackageName())) return;
        Notification n = sbn.getNotification();
        if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle extras = n.extras;
        if (extras == null) return;

        CharSequence title = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence big = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        CharSequence text = big != null ? big : extras.getCharSequence(Notification.EXTRA_TEXT);
        String t = title == null ? "" : title.toString();
        String b = text == null ? "" : text.toString();
        // Only payment-like notifications matter: they mention a Rupiah amount.
        if (!(t + " " + b).toLowerCase().contains("rp")) return;

        String id = sbn.getPackageName() + ":" + sbn.getId() + ":" + sbn.getPostTime();
        NotificationStore.add(this, id, sbn.getPackageName(), t, b, sbn.getPostTime());
    }
}

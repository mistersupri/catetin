package id.catetin.app;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.Locale;
import java.util.regex.Pattern;

/** Collects payment notifications. Nothing leaves the device from here. */
public class CatetinNotificationListener extends NotificationListenerService {
    private static final Pattern AMOUNT = Pattern.compile("(rp\\.?\\s*\\d|idr\\s*\\d)", Pattern.CASE_INSENSITIVE);
    /** Needed for apps we do not know: an amount alone could be a promo. */
    private static final Pattern PAYMENT = Pattern.compile(
        "(pembayaran|membayar|dibayar|bayar|pembelian|transfer|top ?up|topup|debit|kredit|qris|saldo|berhasil|diterima|menerima|penarikan|tarik tunai|purchase|payment)",
        Pattern.CASE_INSENSITIVE);

    @Override
    public void onListenerConnected() {
        NotificationStore.markSeen(this);
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        NotificationStore.markSeen(this);
        String pkg = sbn.getPackageName();
        if (NotificationStore.IGNORED.contains(pkg)) return;
        Notification n = sbn.getNotification();
        if (n == null) return;
        Bundle extras = n.extras;
        if (extras == null) return;

        String title = str(extras.getCharSequence(Notification.EXTRA_TITLE));
        if (title.isEmpty()) title = str(extras.getCharSequence(Notification.EXTRA_TITLE_BIG));
        StringBuilder body = new StringBuilder(str(extras.getCharSequence(Notification.EXTRA_BIG_TEXT)));
        if (body.length() == 0) body.append(str(extras.getCharSequence(Notification.EXTRA_TEXT)));
        CharSequence[] lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (lines != null) for (CharSequence l : lines) if (l != null) body.append(' ').append(l);
        if (body.length() == 0) body.append(str(extras.getCharSequence(Notification.EXTRA_SUB_TEXT)));
        if (body.length() == 0 && n.tickerText != null) body.append(n.tickerText);
        // A bare group summary carries no text of its own; the child notifications are handled separately.
        if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0 && body.length() == 0) return;

        String all = (title + " " + body).toLowerCase(Locale.ROOT);
        if (!AMOUNT.matcher(all).find()) return;
        if (!NotificationStore.WATCHED.contains(pkg) && !PAYMENT.matcher(all).find()) return;

        String id = pkg + ":" + sbn.getId() + ":" + sbn.getPostTime();
        NotificationStore.add(this, id, pkg, title, body.toString(), sbn.getPostTime());
    }

    private static String str(CharSequence c) {
        return c == null ? "" : c.toString();
    }
}

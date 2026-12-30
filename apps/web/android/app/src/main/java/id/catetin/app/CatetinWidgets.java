package id.catetin.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Builds the views of both home screen widgets from what {@link WidgetStore} holds. */
final class CatetinWidgets {
    private CatetinWidgets() {}

    private static final String HIDDEN = "Rp ••••••";

    static String rupiah(long v) {
        String n = NumberFormat.getInstance(new Locale("id", "ID")).format(Math.abs(v));
        return (v < 0 ? "-Rp " : "Rp ") + n;
    }

    private static PendingIntent open(Context c, String uri, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(uri), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static RemoteViews summary(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_summary);
        v.setOnClickPendingIntent(R.id.widget_root, open(c, "catetin://beranda", 1));
        v.setOnClickPendingIntent(R.id.widget_add, open(c, "catetin://catat", 2));
        if (!WidgetStore.has(c)) {
            v.setTextViewText(R.id.widget_balance, "Buka Catetin dulu");
            v.setTextViewText(R.id.widget_today, "-");
            v.setTextViewText(R.id.widget_budget, "-");
            v.setTextViewText(R.id.widget_updated, "");
            return v;
        }
        boolean show = WidgetStore.show(c);
        v.setTextViewText(R.id.widget_balance, show ? rupiah(WidgetStore.balance(c)) : HIDDEN);
        v.setTextViewText(R.id.widget_today, show ? rupiah(WidgetStore.today(c)) : HIDDEN);
        v.setTextViewText(R.id.widget_budget, !WidgetStore.hasBudget(c) ? "Belum diatur" : show ? rupiah(WidgetStore.budgetLeft(c)) : HIDDEN);
        String time = new SimpleDateFormat("HH.mm", new Locale("id", "ID")).format(new Date(WidgetStore.updatedAt(c)));
        v.setTextViewText(R.id.widget_updated, show ? "Diperbarui " + time : "Nominal disembunyikan · " + time);
        return v;
    }

    static RemoteViews quick(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_quick);
        v.setOnClickPendingIntent(R.id.widget_root, open(c, "catetin://catat", 3));
        return v;
    }

    /** Redraws every placed widget, e.g. after the app pushed fresh numbers. */
    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, SummaryWidget.class))) m.updateAppWidget(id, summary(c));
        for (int id : m.getAppWidgetIds(new ComponentName(c, QuickAddWidget.class))) m.updateAppWidget(id, quick(c));
    }
}

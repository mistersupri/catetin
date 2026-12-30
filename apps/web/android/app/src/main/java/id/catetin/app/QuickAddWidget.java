package id.catetin.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** One tap to the "record a transaction" chooser. Needs no data, so it works before the app was ever opened. */
public class QuickAddWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, CatetinWidgets.quick(context));
    }
}

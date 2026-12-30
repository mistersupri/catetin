package id.catetin.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app push the numbers the home screen widgets show. */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        Double balance = call.getDouble("balance"), today = call.getDouble("todayExpense");
        if (balance == null || today == null) { call.reject("balance dan todayExpense wajib"); return; }
        Double left = call.getDouble("budgetRemaining");
        WidgetStore.save(getContext(), Math.round(balance), Math.round(today), left != null, left == null ? 0 : Math.round(left),
            Boolean.TRUE.equals(call.getBoolean("showAmounts", false)));
        CatetinWidgets.refreshAll(getContext());
        call.resolve();
    }

    /** Called on logout so a widget never keeps showing the previous person's numbers. */
    @PluginMethod
    public void clear(PluginCall call) {
        WidgetStore.clear(getContext());
        CatetinWidgets.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        android.appwidget.AppWidgetManager m = android.appwidget.AppWidgetManager.getInstance(getContext());
        int n = m.getAppWidgetIds(new android.content.ComponentName(getContext(), SummaryWidget.class)).length
            + m.getAppWidgetIds(new android.content.ComponentName(getContext(), QuickAddWidget.class)).length;
        JSObject ret = new JSObject();
        ret.put("placed", n);
        call.resolve(ret);
    }
}

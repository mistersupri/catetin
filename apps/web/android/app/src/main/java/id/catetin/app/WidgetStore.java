package id.catetin.app;

import android.content.Context;
import android.content.SharedPreferences;

/** The summary the app last pushed for the home screen widgets. Widgets never call the server themselves. */
final class WidgetStore {
    private static final String FILE = "catetin_widget";
    private WidgetStore() {}

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(FILE, Context.MODE_PRIVATE); }

    static void save(Context c, long balance, long today, boolean hasBudget, long budgetLeft, boolean showAmounts) {
        prefs(c).edit()
            .putLong("balance", balance).putLong("today", today)
            .putBoolean("hasBudget", hasBudget).putLong("budgetLeft", budgetLeft)
            .putBoolean("show", showAmounts).putLong("updatedAt", System.currentTimeMillis())
            .putBoolean("has", true).apply();
    }

    static void clear(Context c) { prefs(c).edit().clear().apply(); }
    static boolean has(Context c) { return prefs(c).getBoolean("has", false); }
    static long balance(Context c) { return prefs(c).getLong("balance", 0); }
    static long today(Context c) { return prefs(c).getLong("today", 0); }
    static boolean hasBudget(Context c) { return prefs(c).getBoolean("hasBudget", false); }
    static long budgetLeft(Context c) { return prefs(c).getLong("budgetLeft", 0); }
    static boolean show(Context c) { return prefs(c).getBoolean("show", false); }
    static long updatedAt(Context c) { return prefs(c).getLong("updatedAt", 0); }
}

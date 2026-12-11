package id.catetin.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Notifications from finance apps that mention a Rupiah amount, kept on this device only
 * until the user turns them into a transaction or dismisses them.
 */
final class NotificationStore {
    private static final String PREFS = "catetin_notifications";
    private static final String KEY = "items";
    private static final long MAX_AGE_MS = 7L * 24 * 60 * 60 * 1000;
    private static final int MAX_ITEMS = 50;

    /** Best-effort list of banking / e-wallet apps. Anything else is ignored and never stored. */
    static final Set<String> WATCHED = new HashSet<>(Arrays.asList(
        "com.gojek.app", "com.gojek.gopay", "id.dana", "ovo.id", "com.shopee.id", "com.grabtaxi.passenger",
        "com.bca", "com.bca.mybca.omni.android", "id.co.bri.brimo", "id.bmri.livin", "src.com.bni",
        "com.jago.digitalBanking", "com.telkom.mwallet", "com.bcadigital.blu", "com.tokopedia.tkpd"
    ));

    private NotificationStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized void add(Context c, String id, String app, String title, String text, long postedAt) {
        try {
            JSONArray current = load(c);
            for (int i = 0; i < current.length(); i++) {
                if (id.equals(current.getJSONObject(i).optString("id"))) return;
            }
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("app", app);
            o.put("title", title);
            o.put("text", text);
            o.put("postedAt", postedAt);
            current.put(o);
            save(c, trim(current));
        } catch (JSONException ignored) {
            // a malformed entry is simply dropped
        }
    }

    static synchronized JSONArray list(Context c) {
        JSONArray kept = trim(load(c));
        save(c, kept);
        return kept;
    }

    static synchronized void remove(Context c, String id) {
        try {
            JSONArray current = load(c);
            JSONArray next = new JSONArray();
            for (int i = 0; i < current.length(); i++) {
                JSONObject o = current.getJSONObject(i);
                if (!id.equals(o.optString("id"))) next.put(o);
            }
            save(c, next);
        } catch (JSONException ignored) {
            // nothing to remove
        }
    }

    private static JSONArray load(Context c) {
        try {
            return new JSONArray(prefs(c).getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static void save(Context c, JSONArray a) {
        prefs(c).edit().putString(KEY, a.toString()).apply();
    }

    /** Drop entries older than a week and keep only the newest MAX_ITEMS. */
    private static JSONArray trim(JSONArray in) {
        long now = System.currentTimeMillis();
        JSONArray fresh = new JSONArray();
        for (int i = 0; i < in.length(); i++) {
            JSONObject o = in.optJSONObject(i);
            if (o != null && now - o.optLong("postedAt", 0) <= MAX_AGE_MS) fresh.put(o);
        }
        JSONArray out = new JSONArray();
        for (int i = Math.max(0, fresh.length() - MAX_ITEMS); i < fresh.length(); i++) out.put(fresh.opt(i));
        return out;
    }
}

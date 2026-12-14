package in.rupeshvastralaya.merchant;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.net.URI;
import java.net.URISyntaxException;

public final class MerchantActivity extends Activity {
    private static final String DEFAULT_ORIGIN = "https://rupeshvastralaya.web.app";
    private static final String ORIGIN_KEY = "merchant_origin";
    private EditText serverAddress;
    private TextView message;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView screen = new ScrollView(this);
        screen.setFillViewport(true);
        screen.setBackgroundColor(Color.rgb(241, 245, 249));
        if (Build.VERSION.SDK_INT >= 30) {
            screen.setOnApplyWindowInsetsListener((view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(WindowInsets.Type.systemBars());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return windowInsets;
            });
        }
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(24), dp(32), dp(24), dp(24));
        screen.addView(content);

        TextView title = new TextView(this);
        title.setText("Rupesh Merchant");
        title.setTextColor(Color.rgb(15, 23, 42));
        title.setTextSize(30);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        content.addView(title);

        TextView summary = new TextView(this);
        summary.setText("Continue with Google as the Admin or as an approved Merchant.");
        summary.setTextSize(16);
        addBelow(content, summary, 10);

        TextView label = new TextView(this);
        label.setText("Merchant server address");
        label.setTextSize(15);
        label.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        addBelow(content, label, 28);

        SharedPreferences prefs = getSharedPreferences("configuration", MODE_PRIVATE);
        serverAddress = new EditText(this);
        serverAddress.setId(View.generateViewId());
        label.setLabelFor(serverAddress.getId());
        serverAddress.setSingleLine(true);
        serverAddress.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        serverAddress.setHint(DEFAULT_ORIGIN);
        serverAddress.setText(startupAddress(prefs.getString(ORIGIN_KEY, DEFAULT_ORIGIN)));
        addBelow(content, serverAddress, 6);

        Button open = new Button(this);
        open.setText("Open merchant dashboard");
        open.setAllCaps(false);
        open.setOnClickListener(view -> openPortal(prefs));
        addBelow(content, open, 12);

        message = new TextView(this);
        message.setTextColor(Color.rgb(159, 18, 57));
        message.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        addBelow(content, message, 8);

        setContentView(screen);
        content.setFocusableInTouchMode(true);
        content.requestFocus();
        if (state == null) {
            content.post(() -> openPortal(prefs));
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void addBelow(LinearLayout parent, View child, int margin) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(margin);
        parent.addView(child, params);
    }

    static String startupAddress(String savedAddress) {
        try {
            URI portal = portalUri(savedAddress);
            if ("https".equals(portal.getScheme()) && !"localhost".equalsIgnoreCase(portal.getHost())) {
                return savedAddress;
            }
        } catch (URISyntaxException ignored) {
            // Use the hosted portal when an old setting is invalid.
        }
        return DEFAULT_ORIGIN;
    }

    static URI portalUri(String address) throws URISyntaxException {
        URI value = new URI(address.trim());
        String host = value.getHost();
        boolean loopback = "localhost".equalsIgnoreCase(host);
        if (host == null || value.getRawUserInfo() != null || value.getRawQuery() != null ||
                value.getRawFragment() != null || value.getPort() > 65535 ||
                (!"https".equalsIgnoreCase(value.getScheme()) &&
                !("http".equalsIgnoreCase(value.getScheme()) && loopback))) {
            throw new URISyntaxException("", "Enter your merchant server’s HTTPS address.");
        }
        String path = value.getPath();
        if (!path.isEmpty() && !"/".equals(path) && !"/merchant".equals(path) && !"/merchant/".equals(path)) {
            throw new URISyntaxException("", "Enter the server address or its /merchant/ page.");
        }
        return new URI(value.getScheme().toLowerCase(java.util.Locale.ROOT),
                null, host, value.getPort(), "/merchant/", null, null);
    }

    private void openPortal(SharedPreferences prefs) {
        try {
            URI portal = portalUri(serverAddress.getText().toString());
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(portal.toString()));
            // Open a browser Custom Tab so Firebase runs in a normal browser context.
            Bundle options = new Bundle();
            options.putBinder("android.support.customtabs.extra.SESSION", null);
            intent.putExtras(options);
            intent.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
            startActivity(intent);
            prefs.edit().putString(ORIGIN_KEY, portal.resolve("/").toString()).apply();
            message.setText("");
        } catch (URISyntaxException error) {
            message.setText(error.getReason());
        } catch (ActivityNotFoundException error) {
            message.setText("Install a browser to open the merchant dashboard.");
        }
    }
}

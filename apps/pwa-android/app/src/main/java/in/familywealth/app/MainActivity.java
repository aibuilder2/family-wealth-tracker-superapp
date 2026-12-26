package in.familywealth.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.Dialog;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.widget.Toast;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.database.Cursor;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends AppCompatActivity {

    private static final String TARGET_URL = "https://family-wealth-tracker-tawny.vercel.app/home";
    private static final String KEY_CAMERA_URI = "fwa_pending_camera_uri";
    private static final String KEY_NATIVE_PICK_TAG = "fwa_pending_native_pick_tag";

    private WebView webView;
    private SwipeRefreshLayout swipeRefresh;
    private ValueCallback<Uri[]> uploadMessage;
    private Uri cameraImageUri;
    private String pendingNativeRequestTag;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private boolean retriedOfflineCache = false;
    private SpeechRecognizer speechRecognizer;

    private final ActivityResultLauncher<String> notificationPermLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), ignored -> {});

    private final ActivityResultLauncher<String> audioPermLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
                if (granted) {
                    runOnUiThread(this::startInlineSpeechRecognizer);
                } else {
                    launchFallbackVoiceIntent();
                }
            });

    private final ActivityResultLauncher<Intent> voiceIntentLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    ArrayList<String> matches = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                    if (matches != null && !matches.isEmpty()) {
                        dispatchVoiceReplyToJs("result", matches.get(0));
                        return;
                    }
                }
                dispatchVoiceReplyToJs("ended", "");
            });

    private void dispatchVoiceReplyToJs(String status, String text) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("status", status);
            obj.put("text", text != null ? text : "");
            final String jsCall = "window.__onAndroidVoiceReply && window.__onAndroidVoiceReply(" + JSONObject.quote(obj.toString()) + ");";
            runOnUiThread(() -> {
                if (webView != null) webView.evaluateJavascript(jsCall, null);
            });
        } catch (Exception ignored) {}
    }

    private void launchFallbackVoiceIntent() {
        try {
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "hi-IN");
            intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "बोलें: 'हाँ / खा ली' या 'अभी खा रहा हूँ'");
            voiceIntentLauncher.launch(intent);
        } catch (Exception e) {
            dispatchVoiceReplyToJs("error", "Voice mic unavailable");
        }
    }

    private void startInlineSpeechRecognizer() {
        try {
            MedicineAlarmReceiver.stopSoundAndTts();
            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                launchFallbackVoiceIntent();
                return;
            }
            if (speechRecognizer != null) {
                try { speechRecognizer.destroy(); } catch (Exception ignored) {}
                speechRecognizer = null;
            }
            speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
            speechRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) { dispatchVoiceReplyToJs("listening", ""); }
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override
                public void onError(int error) {
                    dispatchVoiceReplyToJs("ended", "");
                }
                @Override
                public void onResults(Bundle results) {
                    ArrayList<String> matches = results != null ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                    if (matches != null && !matches.isEmpty()) {
                        dispatchVoiceReplyToJs("result", matches.get(0));
                    } else {
                        dispatchVoiceReplyToJs("ended", "");
                    }
                }
                @Override
                public void onPartialResults(Bundle partialResults) {
                    ArrayList<String> matches = partialResults != null ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                    if (matches != null && !matches.isEmpty()) {
                        dispatchVoiceReplyToJs("partial", matches.get(0));
                    }
                }
                @Override public void onEvent(int eventType, Bundle params) {}
            });

            Intent recogIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            recogIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            recogIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "hi-IN");
            recogIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "hi-IN");
            recogIntent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            recogIntent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            speechRecognizer.startListening(recogIntent);
        } catch (Exception e) {
            launchFallbackVoiceIntent();
        }
    }

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (uploadMessage == null) return;
                Uri[] results = null;
                if (result.getResultCode() == Activity.RESULT_OK) {
                    Intent data = result.getData();
                    if (data != null && data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    } else if (data != null && data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else {
                        if (cameraImageUri == null) {
                            String saved = getPreferences(Context.MODE_PRIVATE).getString(KEY_CAMERA_URI, null);
                            if (saved != null) cameraImageUri = Uri.parse(saved);
                        }
                        if (cameraImageUri != null) {
                            results = new Uri[]{cameraImageUri};
                        }
                    }
                }
                getPreferences(Context.MODE_PRIVATE).edit().remove(KEY_CAMERA_URI).apply();
                cameraImageUri = null;
                uploadMessage.onReceiveValue(results);
                uploadMessage = null;
            });

    private final ActivityResultLauncher<Intent> nativeMediaLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                String tag = pendingNativeRequestTag;
                if (tag == null) {
                    tag = getPreferences(Context.MODE_PRIVATE).getString(KEY_NATIVE_PICK_TAG, "");
                }
                Uri pickedUri = null;
                if (result.getResultCode() == Activity.RESULT_OK) {
                    Intent data = result.getData();
                    if (data != null && data.getData() != null) {
                        pickedUri = data.getData();
                    } else {
                        if (cameraImageUri == null) {
                            String saved = getPreferences(Context.MODE_PRIVATE).getString(KEY_CAMERA_URI, null);
                            if (saved != null) cameraImageUri = Uri.parse(saved);
                        }
                        pickedUri = cameraImageUri;
                    }
                }
                getPreferences(Context.MODE_PRIVATE).edit()
                        .remove(KEY_CAMERA_URI)
                        .remove(KEY_NATIVE_PICK_TAG)
                        .apply();
                cameraImageUri = null;
                pendingNativeRequestTag = null;

                if (pickedUri == null || tag == null || tag.isEmpty()) {
                    dispatchNativePickError(tag, "cancelled");
                    return;
                }

                final Uri finalUri = pickedUri;
                final String finalTag = tag;
                new Thread(() -> processPickedUriForJs(finalTag, finalUri)).start();
            });

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (cameraImageUri != null) {
            outState.putString(KEY_CAMERA_URI, cameraImageUri.toString());
        }
        if (pendingNativeRequestTag != null) {
            outState.putString(KEY_NATIVE_PICK_TAG, pendingNativeRequestTag);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState != null) {
            String savedUri = savedInstanceState.getString(KEY_CAMERA_URI);
            if (savedUri != null) cameraImageUri = Uri.parse(savedUri);
            pendingNativeRequestTag = savedInstanceState.getString(KEY_NATIVE_PICK_TAG);
        }
        setContentView(R.layout.activity_main);

        swipeRefresh = findViewById(R.id.swipeRefresh);
        webView = findViewById(R.id.webView);

        initWebView();

        swipeRefresh.setColorSchemeResources(R.color.primary);
        swipeRefresh.setEnabled(false);
        swipeRefresh.setOnRefreshListener(() -> swipeRefresh.setRefreshing(false));

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        String openRoute = getIntent() != null ? getIntent().getStringExtra("open_route") : null;
        if (openRoute != null && openRoute.startsWith("/")) {
            webView.loadUrl("https://family-wealth-tracker-tawny.vercel.app" + openRoute);
        } else {
            webView.loadUrl(TARGET_URL);
        }
        registerNetworkObserver();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && webView != null) {
            String openRoute = intent.getStringExtra("open_route");
            if (openRoute != null && openRoute.startsWith("/")) {
                webView.loadUrl("https://family-wealth-tracker-tawny.vercel.app" + openRoute);
            }
        }
    }

    private void processPickedUriForJs(String tag, Uri uri) {
        try {
            String mimeType = getContentResolver().getType(uri);
            String fileName = queryFileName(uri);
            if (mimeType == null || mimeType.isEmpty()) {
                mimeType = (fileName != null && fileName.toLowerCase(Locale.US).endsWith(".pdf"))
                        ? "application/pdf"
                        : "image/jpeg";
            }
            if (fileName == null || fileName.isEmpty()) {
                fileName = "application/pdf".equals(mimeType)
                        ? ("medical-report-" + System.currentTimeMillis() + ".pdf")
                        : ("medical-bill-" + System.currentTimeMillis() + ".jpg");
            }

            String dataUrl;
            int byteSize;

            if ("application/pdf".equalsIgnoreCase(mimeType) || fileName.toLowerCase(Locale.US).endsWith(".pdf")) {
                byte[] pdfBytes = readAllBytesLimited(uri, 7 * 1024 * 1024);
                if (pdfBytes == null || pdfBytes.length == 0) {
                    dispatchNativePickError(tag, "PDF फ़ाइल बहुत बड़ी (>7MB) या पढ़ने में असफल रही");
                    return;
                }
                byteSize = pdfBytes.length;
                dataUrl = "data:application/pdf;base64," + Base64.encodeToString(pdfBytes, Base64.NO_WRAP);
                mimeType = "application/pdf";
            } else {
                byte[] rawBytes = readAllBytesLimited(uri, 20 * 1024 * 1024);
                if (rawBytes == null || rawBytes.length == 0) {
                    dispatchNativePickError(tag, "फ़ोटो फ़ाइल खाली या पढ़ने में असफल रही");
                    return;
                }
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length, bounds);

                int sampleSize = 1;
                int maxDim = 1920;
                while ((bounds.outWidth / sampleSize) > maxDim * 2 || (bounds.outHeight / sampleSize) > maxDim * 2) {
                    sampleSize *= 2;
                }

                BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
                decodeOpts.inSampleSize = sampleSize;
                Bitmap bmp = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length, decodeOpts);
                if (bmp == null) {
                    dispatchNativePickError(tag, "इमेज डिकोड नहीं हो सकी");
                    return;
                }

                int w = bmp.getWidth();
                int h = bmp.getHeight();
                if (w > maxDim || h > maxDim) {
                    float scale = Math.min((float) maxDim / w, (float) maxDim / h);
                    Bitmap scaled = Bitmap.createScaledBitmap(bmp, Math.round(w * scale), Math.round(h * scale), true);
                    if (scaled != bmp) bmp.recycle();
                    bmp = scaled;
                }

                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, 88, baos);
                bmp.recycle();
                byte[] jpegBytes = baos.toByteArray();
                byteSize = jpegBytes.length;
                dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(jpegBytes, Base64.NO_WRAP);
                mimeType = "image/jpeg";
                if (!fileName.toLowerCase(Locale.US).endsWith(".jpg") && !fileName.toLowerCase(Locale.US).endsWith(".jpeg")) {
                    fileName = fileName + ".jpg";
                }
            }

            JSONObject payload = new JSONObject();
            payload.put("tag", tag);
            payload.put("ok", true);
            payload.put("name", fileName);
            payload.put("mimeType", mimeType);
            payload.put("size", byteSize);
            payload.put("dataUrl", dataUrl);

            final String jsCall = "window.__onAndroidNativeMedia && window.__onAndroidNativeMedia(" + JSONObject.quote(payload.toString()) + ");";
            runOnUiThread(() -> webView.evaluateJavascript(jsCall, null));
        } catch (Exception ex) {
            dispatchNativePickError(tag, ex.getMessage() != null ? ex.getMessage() : "File read failed");
        }
    }

    private void dispatchNativePickError(String tag, String errorMsg) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("tag", tag != null ? tag : "");
            payload.put("ok", false);
            payload.put("error", errorMsg != null ? errorMsg : "error");
            final String jsCall = "window.__onAndroidNativeMedia && window.__onAndroidNativeMedia(" + JSONObject.quote(payload.toString()) + ");";
            runOnUiThread(() -> {
                if (webView != null) webView.evaluateJavascript(jsCall, null);
            });
        } catch (Exception ignored) {}
    }

    private String queryFileName(Uri uri) {
        try {
            if ("content".equals(uri.getScheme())) {
                try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
                    if (cursor != null && cursor.moveToFirst()) {
                        int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                        if (idx >= 0) return cursor.getString(idx);
                    }
                }
            }
            String path = uri.getLastPathSegment();
            if (path != null && !path.isEmpty()) return path;
        } catch (Exception ignored) {}
        return null;
    }

    private byte[] readAllBytesLimited(Uri uri, int maxBytes) {
        try (InputStream is = getContentResolver().openInputStream(uri)) {
            if (is == null) return null;
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] data = new byte[16384];
            int nRead;
            int total = 0;
            while ((nRead = is.read(data, 0, data.length)) != -1) {
                total += nRead;
                if (total > maxBytes) return null;
                buffer.write(data, 0, nRead);
            }
            return buffer.toByteArray();
        } catch (Exception e) {
            return null;
        }
    }

    private boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network active = cm.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return true;
        }
    }

    private void applyNetworkAwareCacheMode() {
        if (webView == null) return;
        WebSettings s = webView.getSettings();
        s.setCacheMode(isNetworkAvailable() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
    }

    private void registerNetworkObserver() {
        try {
            connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connectivityManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                networkCallback = new ConnectivityManager.NetworkCallback() {
                    @Override
                    public void onAvailable(Network network) {
                        runOnUiThread(() -> applyNetworkAwareCacheMode());
                    }

                    @Override
                    public void onLost(Network network) {
                        runOnUiThread(() -> applyNetworkAwareCacheMode());
                    }
                };
                connectivityManager.registerDefaultNetworkCallback(networkCallback);
            }
        } catch (Exception ignored) {}
    }

    @Override
    protected void onDestroy() {
        try {
            if (connectivityManager != null && networkCallback != null) {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            }
        } catch (Exception ignored) {}
        try {
            if (speechRecognizer != null) {
                speechRecognizer.destroy();
                speechRecognizer = null;
            }
        } catch (Exception ignored) {}
        super.onDestroy();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void initWebView() {
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        }

        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        applyNetworkAwareCacheMode();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setRenderPriority(WebSettings.RenderPriority.HIGH);
        settings.setEnableSmoothTransition(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }

        String verName = "1.0";
        long verCode = 1;
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (pInfo != null) {
                verName = pInfo.versionName != null ? pInfo.versionName : "1.0";
                verCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pInfo.getLongVersionCode() : pInfo.versionCode;
            }
        } catch (Exception ignored) {}
        String rawUa = settings.getUserAgentString();
        String cleanUa = (rawUa != null ? rawUa.replace("; wv)", ")").replace("; wv", "") : "Mozilla/5.0");
        settings.setUserAgentString(cleanUa + " FamilyWealthApp/" + verName + "/" + verCode);

        webView.addJavascriptInterface(new FamilyWealthAndroidBridge(), "FamilyWealthAndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                retriedOfflineCache = false;
                swipeRefresh.setRefreshing(false);
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                swipeRefresh.setRefreshing(false);
                if (request != null && request.isForMainFrame() && !isNetworkAvailable() && !retriedOfflineCache) {
                    retriedOfflineCache = true;
                    view.getSettings().setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
                    view.loadUrl(TARGET_URL);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
                if ("tel".equals(scheme) || "mailto".equals(scheme) || "whatsapp".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        return true;
                    } catch (Exception e) {
                        return true;
                    }
                }
                if ("https".equals(scheme) && request.isForMainFrame()) {
                    String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
                    boolean isInAppAuthOrWeb = host.endsWith("vercel.app")
                            || host.endsWith("supabase.co")
                            || host.equals("accounts.google.com")
                            || host.endsWith(".google.com")
                            || host.endsWith(".gstatic.com")
                            || host.endsWith(".googleapis.com");
                    if (!isInAppAuthOrWeb) {
                        try {
                            startActivity(new Intent(Intent.ACTION_VIEW, uri));
                            return true;
                        } catch (Exception e) {
                            return true;
                        }
                    }
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (request == null) return;
                runOnUiThread(() -> {
                    try {
                        Uri origin = request.getOrigin();
                        String host = origin != null && origin.getHost() != null ? origin.getHost().toLowerCase(Locale.US) : "";
                        if (host.endsWith("vercel.app")) {
                            request.grant(request.getResources());
                        } else {
                            request.deny();
                        }
                    } catch (Exception ignored) {}
                });
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Family Wealth")
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Family Wealth")
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setNegativeButton(android.R.string.cancel, (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            @SuppressLint("SetJavaScriptEnabled")
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                Dialog oauthDialog = new Dialog(MainActivity.this, android.R.style.Theme_DeviceDefault_Light_NoActionBar);
                WebView popupWebView = new WebView(MainActivity.this);
                WebSettings pSettings = popupWebView.getSettings();
                pSettings.setJavaScriptEnabled(true);
                pSettings.setDomStorageEnabled(true);
                pSettings.setAllowFileAccess(false);
                pSettings.setAllowContentAccess(true);
                String rawUa = pSettings.getUserAgentString();
                pSettings.setUserAgentString(rawUa != null ? rawUa.replace("; wv)", ")").replace("; wv", "") : "Mozilla/5.0");
                CookieManager.getInstance().setAcceptThirdPartyCookies(popupWebView, true);

                oauthDialog.setContentView(popupWebView, new ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

                popupWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onReceivedSslError(WebView v, SslErrorHandler handler, SslError err) {
                        handler.cancel();
                    }
                });
                popupWebView.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public void onCloseWindow(WebView window) {
                        try {
                            if (oauthDialog.isShowing()) oauthDialog.dismiss();
                        } catch (Exception ignored) {}
                        try { window.destroy(); } catch (Exception ignored) {}
                    }
                });
                oauthDialog.setOnDismissListener(d -> {
                    try { popupWebView.destroy(); } catch (Exception ignored) {}
                });
                oauthDialog.show();

                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popupWebView);
                resultMsg.sendToTarget();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (uploadMessage != null) {
                    uploadMessage.onReceiveValue(null);
                }
                uploadMessage = filePathCallback;

                boolean wantsBackupJson = false;
                if (fileChooserParams != null && fileChooserParams.getAcceptTypes() != null) {
                    for (String t : fileChooserParams.getAcceptTypes()) {
                        if (t != null && (t.contains("json") || t.contains("text/plain"))) {
                            wantsBackupJson = true;
                            break;
                        }
                    }
                }

                Intent contentSelectionIntent = new Intent(Intent.ACTION_GET_CONTENT);
                contentSelectionIntent.addCategory(Intent.CATEGORY_OPENABLE);
                contentSelectionIntent.setType("*/*");

                if (wantsBackupJson) {
                    Intent chooserIntent = new Intent(Intent.ACTION_CHOOSER);
                    chooserIntent.putExtra(Intent.EXTRA_INTENT, contentSelectionIntent);
                    chooserIntent.putExtra(Intent.EXTRA_TITLE, "बैकअप फ़ाइल (.json) चुनें");
                    fileChooserLauncher.launch(chooserIntent);
                    return true;
                }

                contentSelectionIntent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/pdf"});

                Intent takePictureIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                File photoFile = null;
                try {
                    photoFile = createImageFile();
                    if (photoFile != null) {
                        cameraImageUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", photoFile);
                        getPreferences(Context.MODE_PRIVATE).edit().putString(KEY_CAMERA_URI, cameraImageUri.toString()).apply();
                        takePictureIntent.putExtra(MediaStore.EXTRA_OUTPUT, cameraImageUri);
                        takePictureIntent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    }
                } catch (IOException ex) {
                    cameraImageUri = null;
                }

                boolean isCaptureDirect = fileChooserParams != null && fileChooserParams.isCaptureEnabled();
                if (isCaptureDirect && photoFile != null && takePictureIntent.resolveActivity(getPackageManager()) != null) {
                    try {
                        fileChooserLauncher.launch(takePictureIntent);
                        return true;
                    } catch (Exception ignored) {}
                }

                Intent[] intentArray = (photoFile != null) ? new Intent[]{takePictureIntent} : new Intent[0];

                Intent chooserIntent = new Intent(Intent.ACTION_CHOOSER);
                chooserIntent.putExtra(Intent.EXTRA_INTENT, contentSelectionIntent);
                chooserIntent.putExtra(Intent.EXTRA_TITLE, "बिल फ़ोटो या PDF रिपोर्ट चुनें");
                chooserIntent.putExtra(Intent.EXTRA_INITIAL_INTENTS, intentArray);

                fileChooserLauncher.launch(chooserIntent);
                return true;
            }
        });
    }

    private class FamilyWealthAndroidBridge {
        @JavascriptInterface
        public String getAppVersionJson() {
            try {
                PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                String verName = pInfo != null && pInfo.versionName != null ? pInfo.versionName : "1.0";
                long verCode = pInfo == null ? 1 : (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pInfo.getLongVersionCode() : pInfo.versionCode);
                String installer = "";
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        installer = getPackageManager().getInstallSourceInfo(getPackageName()).getInstallingPackageName();
                    } else {
                        installer = getPackageManager().getInstallerPackageName(getPackageName());
                    }
                } catch (Exception ignored) {}
                JSONObject obj = new JSONObject();
                obj.put("versionName", verName);
                obj.put("versionCode", verCode);
                obj.put("packageName", getPackageName());
                obj.put("installerPackage", installer != null ? installer : "");
                obj.put("hasNativeMedia", true);
                obj.put("hasMedicineAlarm", true);
                return obj.toString();
            } catch (Exception e) {
                return "{\"versionName\":\"1.0\",\"versionCode\":1,\"packageName\":\"" + getPackageName() + "\",\"installerPackage\":\"\"}";
            }
        }

        @JavascriptInterface
        public void openNativeMediaPicker(String requestTag, String mode) {
            runOnUiThread(() -> {
                pendingNativeRequestTag = requestTag;
                getPreferences(Context.MODE_PRIVATE).edit().putString(KEY_NATIVE_PICK_TAG, requestTag).apply();
                if ("camera".equals(mode)) {
                    Intent takePictureIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    try {
                        File photoFile = createImageFile();
                        cameraImageUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", photoFile);
                        getPreferences(Context.MODE_PRIVATE).edit().putString(KEY_CAMERA_URI, cameraImageUri.toString()).apply();
                        takePictureIntent.putExtra(MediaStore.EXTRA_OUTPUT, cameraImageUri);
                        takePictureIntent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        nativeMediaLauncher.launch(takePictureIntent);
                    } catch (Exception ex) {
                        dispatchNativePickError(requestTag, "कैमरा खोलने में त्रुटि");
                    }
                } else if ("pdf".equals(mode)) {
                    Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                    pick.addCategory(Intent.CATEGORY_OPENABLE);
                    pick.setType("*/*");
                    pick.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "image/*"});
                    nativeMediaLauncher.launch(Intent.createChooser(pick, "PDF रिपोर्ट या फ़ोटो चुनें"));
                } else {
                    Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                    pick.addCategory(Intent.CATEGORY_OPENABLE);
                    pick.setType("image/*");
                    nativeMediaLauncher.launch(Intent.createChooser(pick, "गैलरी से बिल/रिपोर्ट चुनें"));
                }
            });
        }

        @JavascriptInterface
        public void scheduleMedicineAlarm(int alarmId, long triggerAtMillis, String title, String hindiSpeechText, boolean isCallMode) {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                                != PackageManager.PERMISSION_GRANTED) {
                            notificationPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
                        }
                    }
                    AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                    if (am == null) return;
                    Intent intent = new Intent(MainActivity.this, MedicineAlarmReceiver.class);
                    intent.putExtra(MedicineAlarmReceiver.EXTRA_ALARM_ID, alarmId);
                    intent.putExtra(MedicineAlarmReceiver.EXTRA_TITLE, title);
                    intent.putExtra(MedicineAlarmReceiver.EXTRA_SPEECH, hindiSpeechText);
                    intent.putExtra(MedicineAlarmReceiver.EXTRA_IS_CALL, isCallMode);
                    PendingIntent pi = PendingIntent.getBroadcast(
                            MainActivity.this,
                            alarmId,
                            intent,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    );
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
                        } else {
                            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
                        }
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void cancelMedicineAlarm(int alarmId) {
            try {
                AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                if (am == null) return;
                Intent intent = new Intent(MainActivity.this, MedicineAlarmReceiver.class);
                PendingIntent pi = PendingIntent.getBroadcast(
                        MainActivity.this,
                        alarmId,
                        intent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                am.cancel(pi);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void speakHindi(String text) {
            if (text == null || text.trim().isEmpty()) return;
            MedicineAlarmReceiver.speakTextHindi(getApplicationContext(), text);
        }

        @JavascriptInterface
        public void stopMedicineSound() {
            MedicineAlarmReceiver.stopSoundAndTts();
        }

        @JavascriptInterface
        public void startHindiVoiceListen() {
            runOnUiThread(() -> {
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                        == PackageManager.PERMISSION_GRANTED) {
                    startInlineSpeechRecognizer();
                } else {
                    audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO);
                }
            });
        }

        @JavascriptInterface
        public void stopHindiVoiceListen() {
            runOnUiThread(() -> {
                try {
                    if (speechRecognizer != null) {
                        speechRecognizer.stopListening();
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void openUpdateUrl(String targetUrl) {
            if (targetUrl == null) return;
            String trimmed = targetUrl.trim();
            if (!trimmed.startsWith("https://") && !trimmed.startsWith("market://")) return;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(trimmed));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {}
            });
        }

        private byte[] decodePayloadBytes(String payload) {
            if (payload == null) return new byte[0];
            if (payload.startsWith("data:")) {
                int comma = payload.indexOf(',');
                if (comma > 0) {
                    String meta = payload.substring(0, comma);
                    String body = payload.substring(comma + 1);
                    if (meta.contains(";base64")) {
                        return Base64.decode(body, Base64.DEFAULT);
                    }
                    return Uri.decode(body).getBytes(StandardCharsets.UTF_8);
                }
            }
            return payload.getBytes(StandardCharsets.UTF_8);
        }

        @JavascriptInterface
        public boolean downloadFileFromData(String fileName, String mimeType, String payload) {
            try {
                byte[] bytes = decodePayloadBytes(payload);
                String safeName = (fileName == null || fileName.trim().isEmpty())
                        ? ("family-wealth-" + System.currentTimeMillis() + ".json")
                        : fileName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
                String safeMime = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/FamilyWealth");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                            if (os != null) os.write(bytes);
                        }
                        runOnUiThread(() -> Toast.makeText(MainActivity.this,
                                "✅ Downloads/FamilyWealth में सेव हुआ: " + safeName, Toast.LENGTH_LONG).show());
                        return true;
                    }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir != null && !dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                    }
                    runOnUiThread(() -> Toast.makeText(MainActivity.this,
                            "✅ सेव हुआ: " + outFile.getAbsolutePath(), Toast.LENGTH_LONG).show());
                    return true;
                }
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "⚠️ फ़ाइल सेव नहीं हो सकी: " + e.getMessage(), Toast.LENGTH_SHORT).show());
            }
            return false;
        }

        @JavascriptInterface
        public boolean shareFileFromData(String fileName, String mimeType, String payload) {
            try {
                byte[] bytes = decodePayloadBytes(payload);
                String safeName = (fileName == null || fileName.trim().isEmpty())
                        ? ("family-wealth-backup-" + System.currentTimeMillis() + ".json")
                        : fileName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
                String safeMime = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;

                File outFile = new File(getCacheDir(), safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                }
                Uri contentUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", outFile);
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(safeMime);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, "Family Wealth SuperApp Backup");
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(shareIntent, "बैकअप फ़ाइल भेजें / सेव करें")));
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    private File createImageFile() throws IOException {
        String timeStamp = new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.getDefault()).format(new Date());
        String imageFileName = "MEDICAL_" + timeStamp + "_";
        File storageDir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        return File.createTempFile(imageFileName, ".jpg", storageDir);
    }
}

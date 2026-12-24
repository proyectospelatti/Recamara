package com.valle.cota17;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.util.Arrays;

// El único documento de la aplicación va embebido en el APK.
public final class GameActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private static final String REPORTES = "https://romantic-blue-jay-72.hostingersite.com/reportes/enviar.php";
    private static final String SALAS = "https://romantic-blue-jay-72.hostingersite.com/salas/api.php";
    private WebView game;
    private final Red red = new Red();
    // Anfitrión de una partida por internet: la página corre la partida para todos.
    private volatile boolean anfitrion;
    private PowerManager.WakeLock despierto;
    // Google Play Juegos (android/juegos): solo está en la versión compilada con su identificador. Null: apagado.
    private Object juegos;

    // Lo que ve la página (red.js) para jugar con otros en el mismo wifi.
    private final class Puente {
        @JavascriptInterface public String abrir(String info) { return red.open(info); }
        @JavascriptInterface public void info(String json) { red.info(json); }
        @JavascriptInterface public void cerrar() { red.close(); }
        @JavascriptInterface public void buscar() { red.search(); }
        @JavascriptInterface public String salas() { return red.rooms(); }
        // Única dirección que el juego puede abrir afuera: su propia ficha en la tienda.
        @JavascriptInterface public void tienda() {
            runOnUiThread(new Runnable() { @Override public void run() {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + getPackageName()))); }
                catch (ActivityNotFoundException e) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + getPackageName()))); }
                    catch (ActivityNotFoundException nada) { /* sin tienda ni navegador */ }
                }
            } });
        }
        @JavascriptInterface public void anfitrion(boolean si) { anfitrion = si; if (!si) soltar(); }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams layout = getWindow().getAttributes();
            layout.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(layout);
        }

        game = new WebView(this);
        game.setBackgroundColor(0xff151d19);
        game.setHorizontalScrollBarEnabled(false);
        game.setVerticalScrollBarEnabled(false);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        game.setKeepScreenOn(true);
        game.setLongClickable(true);
        game.setFilterTouchesWhenObscured(true);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setTextZoom(100);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        // El manejador de android_asset funciona sin permiso de lectura de archivos.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);

        // WebSocket de la red local (ws) o de un servidor TLS (wss). Se bloquean
        // la navegación, los subdocumentos y la carga de recursos web externos.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.isForMainFrame() || !HOME.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                // blob: y data: los crea la propia página (el limitador de sonido se carga así).
                if (HOME.equals(request.getUrl().toString()) || "data".equals(scheme) || "blob".equals(scheme)
                        || "ws".equals(scheme) || "wss".equals(scheme)) return null;
                // Únicas salidas a internet: la lista de partidas y el reporte de errores que el jugador decide mandar.
                if (REPORTES.equals(request.getUrl().toString()) || SALAS.equals(request.getUrl().toString())) return null;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                        null, new ByteArrayInputStream(new byte[0]));
            }
            // Android le sacó la memoria al juego: se vuelve a abrir en lugar de cerrarse con un error.
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != game) return true;
                game = null;
                if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                red.close();
                anfitrion = false;
                soltar();
                if (!isFinishing()) recreate();
                return true;
            }
        });
        // Solo se carga la página embebida, así que nadie más puede usar este puente.
        game.addJavascriptInterface(new Puente(), "C17Red");
        try {
            juegos = Class.forName("com.valle.cota17.Juegos").getConstructor(Activity.class, WebView.class).newInstance(this, game);
            game.addJavascriptInterface(juegos, "C17Nube");
        } catch (Exception e) { juegos = null; /* versión sin Play Juegos: el progreso queda en el equipo */ }
        setContentView(game);
        immerse();
        // El joystick está sobre el borde izquierdo: ahí deslizar el dedo no es "atrás" ni salir del juego.
        if (Build.VERSION.SDK_INT >= 29) game.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
                int w = r - l, h = b - t, side = w / 8;
                v.setSystemGestureExclusionRects(Arrays.asList(new Rect(0, 0, side, h), new Rect(w - side, 0, w, h)));
            }
        });
        if (Build.VERSION.SDK_INT >= 33) Atras.enable(this);
        game.loadUrl(HOME);
    }

    // Botón atrás: cierra el panel abierto, o abre la pausa si se está jugando. En el menú, manda el juego al fondo.
    private void back() {
        if (game == null) { moveTaskToBack(true); return; }
        game.evaluateJavascript("!!(window.cotaAtras && window.cotaAtras())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String done) { if (!"true".equals(done)) moveTaskToBack(true); }
        });
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }
    // Aparte, para que los Android viejos nunca carguen una clase que no tienen.
    private static final class Atras {
        static void enable(final GameActivity a) {
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, new OnBackInvokedCallback() {
                @Override public void onBackInvoked() { a.back(); }
            });
        }
    }

    @SuppressWarnings("deprecation")
    private void immerse() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immerse();
    }

    // Pantalla apagada por accidente: el procesador sigue despierto hasta tres minutos para no cortarles la partida a los
    // demás. La página cierra la sala sola a los dos si el anfitrión no vuelve (anfitrion.js).
    private synchronized void sostener() {
        if (despierto == null) {
            PowerManager p = (PowerManager) getSystemService(POWER_SERVICE);
            if (p == null) return;
            despierto = p.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "cota17:anfitrion");
            despierto.setReferenceCounted(false);
        }
        despierto.acquire(180000);
    }
    private synchronized void soltar() {
        if (despierto != null && despierto.isHeld()) despierto.release();
    }

    @Override protected void onResume() {
        super.onResume();
        soltar();
        if (game != null) game.onResume();
        if (juegos != null) try { juegos.getClass().getMethod("comprobar").invoke(juegos); } catch (Exception e) { /* sin sesión se juega igual */ }
        immerse();
    }

    @Override protected void onPause() {
        if (game != null) {
            game.evaluateJavascript("window.dispatchEvent(new Event('blur'))", null);
            // El anfitrión sigue corriendo: los demás están jugando en su celular.
            if (red.hosting() || anfitrion) sostener();
            else game.onPause();
        }
        super.onPause();
    }

    @Override protected void onDestroy() {
        anfitrion = false;
        soltar();
        red.close();
        if (game != null) {
            if (game.getParent() instanceof ViewGroup) {
                ((ViewGroup) game.getParent()).removeView(game);
            }
            game.destroy();
            game = null;
        }
        super.onDestroy();
    }
}

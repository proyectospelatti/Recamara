package com.valle.cota17;

import android.app.Activity;
import android.content.Intent;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.Player;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import com.google.android.gms.tasks.OnCompleteListener;
import com.google.android.gms.tasks.OnSuccessListener;
import com.google.android.gms.tasks.Task;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.concurrent.Executor;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// Puente entre la página (src/nube.js, objeto C17Nube) y Google Play Juegos. GameActivity lo crea por su nombre, así
// la app compila y anda igual sin esta clase. Nunca decide nada sobre el progreso: si hay dos copias distintas, se
// las pasa a la página, que sabe juntarlas sin perder nada.
public final class Juegos {
    private static final String PARTIDA = "progreso";
    private static final int VUELTAS = 8, PANTALLA = 4017;
    private final Activity app;
    private final WebView web;
    private volatile boolean sesion;
    private volatile String jugador = "";
    // Lo último que se leyó o se guardó: si en la nube hay otra cosa, la escribió otro equipo.
    private String conocido = "";

    public Juegos(Activity a, WebView w) {
        app = a;
        web = w;
    }

    // ---------- Sesión ----------
    // La llama GameActivity al abrir y al volver de otra aplicación.
    public void comprobar() {
        PlayGames.getGamesSignInClient(app).isAuthenticated().addOnCompleteListener(new OnCompleteListener<AuthenticationResult>() {
            @Override public void onComplete(Task<AuthenticationResult> t) { entro(t, 0); }
        });
    }
    private void entro(Task<AuthenticationResult> t, final int n) {
        boolean ok = t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated(), antes = sesion;
        sesion = ok;
        if (n > 0) decir(ok ? nuevo(n) : falla(n, "sesion"));
        if (!ok || antes) return;
        PlayGames.getPlayersClient(app).getCurrentPlayer().addOnCompleteListener(new OnCompleteListener<Player>() {
            @Override public void onComplete(Task<Player> p) {
                if (p.isSuccessful() && p.getResult() != null) jugador = p.getResult().getDisplayName();
                decir(poner(nuevo(0), "que", "sesion"));
            }
        });
    }
    @JavascriptInterface public String estado() {
        JSONObject o = new JSONObject();
        poner(o, "sesion", sesion);
        poner(o, "jugador", jugador);
        poner(o, "logros", !dato("juegos_logro_primera").isEmpty());
        poner(o, "tabla", !dato("juegos_tabla_experiencia").isEmpty());
        return o.toString();
    }
    @JavascriptInterface public void entrar(final int n) {
        app.runOnUiThread(new Runnable() { @Override public void run() {
            PlayGames.getGamesSignInClient(app).signIn().addOnCompleteListener(new OnCompleteListener<AuthenticationResult>() {
                @Override public void onComplete(Task<AuthenticationResult> t) { entro(t, n); }
            });
        } });
    }

    // ---------- Entrar con Google ----------
    // Abre el selector de cuentas del teléfono y le pasa a la página la credencial firmada por Google, que comprueba el
    // sitio. cliente: identificador público de la web (el de Android lo pone el teléfono con la firma de la app).
    private final Executor pantalla = new Executor() {
        private final Handler h = new Handler(Looper.getMainLooper());
        @Override public void execute(Runnable r) { h.post(r); }
    };
    @JavascriptInterface public void google(final int n, final String cliente) {
        if (cliente == null || !cliente.matches("[a-z0-9-]{20,90}\\.apps\\.googleusercontent\\.com")) { decir(falla(n, "formato")); return; }
        app.runOnUiThread(new Runnable() { @Override public void run() {
            try {
                GetCredentialRequest pedido = new GetCredentialRequest.Builder()
                    .addCredentialOption(new GetSignInWithGoogleOption.Builder(cliente).build()).build();
                CredentialManager.create(app).getCredentialAsync(app, pedido, new CancellationSignal(), pantalla,
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse r) {
                            Credential c = r.getCredential();
                            if (!(c instanceof CustomCredential) || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) { decir(falla(n, "formato")); return; }
                            try { decir(poner(nuevo(n), "credencial", GoogleIdTokenCredential.createFrom(c.getData()).getIdToken())); }
                            catch (RuntimeException e) { decir(falla(n, "formato")); }
                        }
                        @Override public void onError(GetCredentialException e) {
                            decir(falla(n, e instanceof GetCredentialCancellationException ? "cancelado" : e instanceof NoCredentialException ? "sincuenta" : e.getType() + " " + e.getMessage()));
                        }
                    });
            } catch (RuntimeException e) { decir(falla(n, motivo(e))); }
        } });
    }
    // Al cambiar de cuenta, que la próxima vez vuelva a preguntar cuál.
    @JavascriptInterface public void olvidar() {
        app.runOnUiThread(new Runnable() { @Override public void run() {
            CredentialManager.create(app).clearCredentialStateAsync(new ClearCredentialStateRequest(), null, pantalla,
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override public void onResult(Void v) { /* listo */ }
                    @Override public void onError(ClearCredentialException e) { /* no cambia nada: la página ya se vació */ }
                });
        } });
    }

    // ---------- Partida guardada ----------
    private interface Abierta { void lista(Snapshot s, List<String> copias, String error); }
    private void abrir(final Abierta fin) {
        app.runOnUiThread(new Runnable() { @Override public void run() {
            if (!sesion) { fin.lista(null, new ArrayList<String>(), "sesion"); return; }
            PlayGames.getSnapshotsClient(app).open(PARTIDA, true, SnapshotsClient.RESOLUTION_POLICY_MANUAL)
                .addOnCompleteListener(new OnCompleteListener<SnapshotsClient.DataOrConflict<Snapshot>>() {
                    @Override public void onComplete(Task<SnapshotsClient.DataOrConflict<Snapshot>> t) { seguir(t, new ArrayList<String>(), 0, fin); }
                });
        } });
    }
    // Dos equipos guardaron a la vez: se juntan las dos copias para la página y se destraba con la más avanzada.
    private void seguir(Task<SnapshotsClient.DataOrConflict<Snapshot>> t, final List<String> copias, final int vuelta, final Abierta fin) {
        if (!t.isSuccessful() || t.getResult() == null) { fin.lista(null, copias, motivo(t.getException())); return; }
        SnapshotsClient.DataOrConflict<Snapshot> r = t.getResult();
        if (!r.isConflict()) { fin.lista(r.getData(), copias, null); return; }
        SnapshotsClient.SnapshotConflict c = r.getConflict();
        if (c == null || vuelta >= VUELTAS) { fin.lista(null, copias, "conflicto"); return; }
        Snapshot a = c.getSnapshot(), b = c.getConflictingSnapshot();
        copias.add(leerTexto(a));
        copias.add(leerTexto(b));
        Snapshot queda = a.getMetadata().getProgressValue() >= b.getMetadata().getProgressValue() ? a : b;
        PlayGames.getSnapshotsClient(app).resolveConflict(c.getConflictId(), queda)
            .addOnCompleteListener(new OnCompleteListener<SnapshotsClient.DataOrConflict<Snapshot>>() {
                @Override public void onComplete(Task<SnapshotsClient.DataOrConflict<Snapshot>> t2) { seguir(t2, copias, vuelta + 1, fin); }
            });
    }
    private static String leerTexto(Snapshot s) {
        try {
            byte[] b = s.getSnapshotContents().readFully();
            return b == null ? "" : new String(b, StandardCharsets.UTF_8);
        } catch (Exception e) { return ""; }
    }
    private static JSONArray lista(List<String> copias) {
        JSONArray a = new JSONArray();
        for (String c : new LinkedHashSet<String>(copias)) if (!c.isEmpty()) a.put(c);
        return a;
    }
    @JavascriptInterface public void leer(final int n) {
        abrir(new Abierta() { @Override public void lista(Snapshot s, List<String> copias, String error) {
            if (s == null) { decir(falla(n, error)); return; }
            String t = leerTexto(s);
            copias.add(t);
            conocido = t;
            PlayGames.getSnapshotsClient(app).discardAndClose(s);
            decir(poner(nuevo(n), "copias", Juegos.lista(copias)));
        } });
    }
    // Guarda, salvo que en la nube haya algo que esta página todavía no vio: en ese caso no pisa nada y se lo devuelve
    // en "copias" para que lo junte y vuelva a pedir.
    @JavascriptInterface public void guardar(final int n, final String texto, final String info) {
        abrir(new Abierta() { @Override public void lista(Snapshot s, List<String> copias, String error) {
            if (s == null) { decir(falla(n, error)); return; }
            String hay = leerTexto(s);
            if (!copias.isEmpty() || (!hay.isEmpty() && !hay.equals(conocido))) {
                copias.add(hay);
                conocido = hay;
                PlayGames.getSnapshotsClient(app).discardAndClose(s);
                decir(poner(falla(n, "distinto"), "copias", Juegos.lista(copias)));
                return;
            }
            JSONObject d;
            try { d = new JSONObject(info); } catch (JSONException e) { d = new JSONObject(); }
            s.getSnapshotContents().writeBytes(texto.getBytes(StandardCharsets.UTF_8));
            SnapshotMetadataChange ficha = new SnapshotMetadataChange.Builder()
                .setDescription(d.optString("rango", "Cota 17"))
                .setProgressValue(Math.max(0, d.optLong("exp")))
                .setPlayedTimeMillis(Math.max(0, d.optLong("segundos")) * 1000)
                .build();
            PlayGames.getSnapshotsClient(app).commitAndClose(s, ficha).addOnCompleteListener(
                new OnCompleteListener<com.google.android.gms.games.snapshot.SnapshotMetadata>() {
                    @Override public void onComplete(Task<com.google.android.gms.games.snapshot.SnapshotMetadata> t) {
                        if (t.isSuccessful()) conocido = texto;
                        decir(t.isSuccessful() ? nuevo(n) : falla(n, motivo(t.getException())));
                    }
                });
        } });
    }

    // ---------- Logros y tabla de posiciones ----------
    @JavascriptInterface public void logro(final String id) {
        final String play = id == null || !id.matches("[a-z0-9]{3,20}") ? "" : dato("juegos_logro_" + id);
        if (play.isEmpty() || !sesion) return;
        app.runOnUiThread(new Runnable() { @Override public void run() { PlayGames.getAchievementsClient(app).unlock(play); } });
    }
    @JavascriptInterface public void puntaje(final String exp) {
        final String tabla = dato("juegos_tabla_experiencia");
        final long v;
        try { v = Long.parseLong(exp); } catch (NumberFormatException e) { return; }
        if (tabla.isEmpty() || !sesion || v <= 0) return;
        app.runOnUiThread(new Runnable() { @Override public void run() { PlayGames.getLeaderboardsClient(app).submitScore(tabla, v); } });
    }
    @JavascriptInterface public void ver(final String que) {
        if (!sesion) return;
        app.runOnUiThread(new Runnable() { @Override public void run() {
            Task<Intent> t = "tabla".equals(que)
                ? PlayGames.getLeaderboardsClient(app).getLeaderboardIntent(dato("juegos_tabla_experiencia"))
                : PlayGames.getAchievementsClient(app).getAchievementsIntent();
            t.addOnSuccessListener(new OnSuccessListener<Intent>() {
                @SuppressWarnings("deprecation")
                @Override public void onSuccess(Intent i) { app.startActivityForResult(i, PANTALLA); }
            });
        } });
    }

    // ---------- Ayudas ----------
    // Identificadores que armar.sh pasa de juegos.properties a los recursos.
    private String dato(String nombre) {
        int id = app.getResources().getIdentifier(nombre, "string", app.getPackageName());
        return id == 0 ? "" : app.getString(id).trim();
    }
    private static String motivo(Exception e) { return e == null || e.getMessage() == null ? "desconocido" : e.getMessage(); }
    private static JSONObject poner(JSONObject o, String k, Object v) {
        try { o.put(k, v); } catch (JSONException e) { /* no pasa con estos datos */ }
        return o;
    }
    private static JSONObject nuevo(int n) { return poner(new JSONObject(), "n", n); }
    private static JSONObject falla(int n, String error) { return poner(nuevo(n), "error", error == null ? "desconocido" : error); }
    private void decir(final JSONObject o) {
        app.runOnUiThread(new Runnable() { @Override public void run() {
            if (!app.isDestroyed()) web.evaluateJavascript("window.cotaNube&&window.cotaNube(" + o + ")", null);
        } });
    }
}

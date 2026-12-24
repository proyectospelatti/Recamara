package com.valle.cota17;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

// Arranca Google Play Juegos apenas abre la app: con la versión 2 el inicio de sesión es automático. Solo entra en
// la compilación con identificador (android/juegos/juegos.properties).
public final class JuegosApp extends Application {
    @Override public void onCreate() {
        super.onCreate();
        PlayGamesSdk.initialize(this);
    }
}

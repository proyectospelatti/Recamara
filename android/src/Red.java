package com.valle.cota17;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

// Partidas en el mismo wifi, sin servidor: el celular que crea la sala corre la simulación en la página y
// esta clase hace de cartero. Los demás se conectan acá por WebSocket y cada mensaje pasa a la página del
// anfitrión, que está conectada por 127.0.0.1. También busca salas abiertas en la red.
// No usa nada propio de Android, así se prueba en cualquier PC con Java.
public final class Red {
    static final int[] PORTS = {47817, 8787};
    static final int MAX = 31, FRAME = 2048, QUEUE = 512 * 1024;
    private static final byte[] END = new byte[0];
    private ServerSocket door;
    private String key = "";
    private volatile String card = "{}";
    private volatile Pipe host;
    private final Map<Integer, Pipe> guests = new ConcurrentHashMap<Integer, Pipe>();
    private final AtomicInteger next = new AtomicInteger(1);
    private volatile Map<String, String> found = Collections.emptyMap();
    private volatile boolean searching;

    // ---------- Sala ----------
    public synchronized String open(String info) {
        close();
        card = info;
        byte[] raw = new byte[12];
        new SecureRandom().nextBytes(raw);
        StringBuilder k = new StringBuilder();
        for (byte b : raw) k.append(String.format("%02x", b & 255));
        key = k.toString();
        try {
            final ServerSocket s = new ServerSocket();
            s.setReuseAddress(true);
            s.bind(new InetSocketAddress(PORTS[0]), 32);
            door = s;
            thread("sala", new Runnable() { public void run() {
                while (!s.isClosed()) try {
                    final Socket c = s.accept();
                    thread("visita", new Runnable() { public void run() { greet(c); } });
                } catch (IOException e) { if (s.isClosed()) return; }
            } });
        } catch (IOException e) {
            close();
            return "{\"error\":\"No se pudo abrir la sala en este celular.\"}";
        }
        List<String> ips = addresses();
        return "{\"port\":" + PORTS[0] + ",\"key\":\"" + key + "\",\"ip\":\"" + (ips.isEmpty() ? "" : ips.get(0)) + "\"}";
    }
    public void info(String json) { card = json; }
    public synchronized boolean hosting() { return door != null; }
    public synchronized void close() {
        if (door != null) try { door.close(); } catch (IOException e) { /* ya estaba */ }
        door = null;
        if (host != null) host.stop();
        host = null;
        for (Pipe g : guests.values()) g.stop();
        guests.clear();
    }

    private static void thread(String name, Runnable job) {
        Thread t = new Thread(job, "red-" + name);
        t.setDaemon(true);
        t.start();
    }
    private void greet(Socket c) {
        try {
            c.setTcpNoDelay(true);
            c.setSoTimeout(5000);
            InputStream in = new BufferedInputStream(c.getInputStream(), 8192);
            String[] head = header(in);
            if (head == null) { c.close(); return; }
            String path = head[0].split(" ").length > 1 ? head[0].split(" ")[1] : "";
            String token = null;
            for (String line : head) if (line.toLowerCase().startsWith("sec-websocket-key:")) token = line.substring(18).trim();
            if (token == null) {
                boolean ok = path.equals("/sala") && host != null;
                byte[] body = (ok ? card : "404").getBytes(StandardCharsets.UTF_8);
                c.getOutputStream().write(("HTTP/1.1 " + (ok ? "200 OK" : "404 Not Found") + "\r\nContent-Type: application/json; charset=utf-8\r\n"
                    + "Access-Control-Allow-Origin: *\r\nConnection: close\r\nContent-Length: " + body.length + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                c.getOutputStream().write(body);
                c.close();
                return;
            }
            // La página del anfitrión entra solo desde el propio celular y con su clave.
            boolean owner = path.equals("/host?" + key) && c.getInetAddress().isLoopbackAddress();
            if (owner ? host != null : !path.equals("/") || host == null || guests.size() >= MAX) { c.close(); return; }
            byte[] sha = MessageDigest.getInstance("SHA-1").digest((token + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII));
            c.getOutputStream().write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + base64(sha) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            // Un jugador manda 30 mensajes por segundo: si calla mucho, se fue.
            c.setSoTimeout(owner ? 0 : 20000);
            Pipe p = new Pipe(c, in, owner ? 0 : 1 + next.getAndIncrement() % 60000);
            if (owner) host = p;
            else { guests.put(p.id, p); toHost(p.id, 0, END); }
            p.write();
            p.read();
        } catch (Exception e) {
            try { c.close(); } catch (IOException x) { /* ya estaba */ }
        }
    }
    private static String[] header(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int end = 0, q;
        while (end < 4) {
            if ((q = in.read()) < 0 || b.size() > 8192) return null;
            b.write(q);
            end = q == (end % 2 == 0 ? '\r' : '\n') ? end + 1 : q == '\r' ? 1 : 0;
        }
        return b.toString("US-ASCII").split("\r\n");
    }
    private void toHost(int id, int type, byte[] data) {
        Pipe h = host;
        if (h == null) return;
        byte[] f = new byte[data.length + 3];
        f[0] = (byte) id; f[1] = (byte) (id >> 8); f[2] = (byte) type;
        System.arraycopy(data, 0, f, 3, data.length);
        h.send(2, f);
    }

    // Una conexión WebSocket: un hilo lee y otro escribe.
    private final class Pipe {
        final Socket socket; final InputStream in; final int id;
        final LinkedBlockingQueue<byte[]> out = new LinkedBlockingQueue<byte[]>();
        final AtomicInteger waiting = new AtomicInteger();
        volatile boolean over;
        Pipe(Socket s, InputStream i, int n) { socket = s; in = i; id = n; }
        void send(int op, byte[] data) {
            if (over) return;
            // Con la red trabada se saltean cuadros del juego (el próximo trae todo), nunca los avisos.
            if (id != 0 && op == 2 && waiting.get() > QUEUE / 4) return;
            if (waiting.get() > QUEUE * 4) { stop(); return; }
            int n = data.length, h = n < 126 ? 2 : n < 65536 ? 4 : 10;
            byte[] f = new byte[h + n];
            f[0] = (byte) (128 | op);
            if (h == 2) f[1] = (byte) n;
            else if (h == 4) { f[1] = 126; f[2] = (byte) (n >> 8); f[3] = (byte) n; }
            else { f[1] = 127; for (int i = 0; i < 4; i++) f[9 - i] = (byte) (n >> (8 * i)); }
            System.arraycopy(data, 0, f, h, n);
            waiting.addAndGet(f.length);
            out.add(f);
        }
        void write() {
            thread("escribe", new Runnable() { public void run() {
                try {
                    OutputStream o = socket.getOutputStream();
                    for (byte[] f; (f = out.take()) != END; waiting.addAndGet(-f.length)) o.write(f);
                } catch (Exception e) { /* se cortó: lo cierra el que lee */ }
                try { socket.close(); } catch (IOException e) { /* ya estaba */ }
            } });
        }
        void read() {
            ByteArrayOutputStream whole = new ByteArrayOutputStream();
            int kind = 0;
            try {
                while (!over) {
                    int a = need(), b = need(), op = a & 15, n = b & 127;
                    if (n == 126) n = need() << 8 | need();
                    else if (n == 127) { for (int i = 0; i < 4; i++) if (need() != 0) return; n = need() << 24 | need() << 16 | need() << 8 | need(); }
                    if ((b & 128) == 0 || n < 0 || n > (id == 0 ? 4 << 20 : FRAME)) return;
                    byte[] mask = take(4), d = take(n);
                    for (int i = 0; i < n; i++) d[i] ^= mask[i & 3];
                    if (op == 8) return;
                    if (op == 9) { send(10, d); continue; }
                    if (op > 2) continue;
                    if (op != 0) { kind = op; whole.reset(); }
                    if (whole.size() + n > (id == 0 ? 4 << 20 : FRAME)) return;
                    whole.write(d, 0, n);
                    if ((a & 128) != 0) deliver(kind, whole.toByteArray());
                }
            } catch (IOException e) { /* se fue */ } finally { stop(); }
        }
        void deliver(int kind, byte[] d) {
            if (id != 0) { if (kind == 1) toHost(id, 1, d); return; }
            if (kind != 2 || d.length < 3) return;
            Pipe g = guests.get((d[0] & 255) | (d[1] & 255) << 8);
            if (g == null) return;
            if (d[2] == 9) { g.stop(); return; }
            byte[] body = new byte[d.length - 3];
            System.arraycopy(d, 3, body, 0, body.length);
            g.send(d[2] == 1 ? 1 : 2, body);
        }
        int need() throws IOException { int q = in.read(); if (q < 0) throw new EOFException(); return q; }
        byte[] take(int n) throws IOException {
            byte[] d = new byte[n];
            for (int i = 0, k; i < n; i += k) if ((k = in.read(d, i, n - i)) < 0) throw new EOFException();
            return d;
        }
        void stop() {
            synchronized (this) { if (over) return; over = true; }
            out.add(END);
            if (id != 0) { guests.remove(id); toHost(id, 8, END); return; }
            // Se fue el anfitrión: se termina para todos.
            if (host == this) { host = null; for (Pipe g : guests.values()) g.stop(); }
        }
    }

    // ---------- Buscar salas ----------
    public void search() {
        if (searching) return;
        searching = true;
        thread("busca", new Runnable() { public void run() {
            final Map<String, String> seen = Collections.synchronizedMap(new TreeMap<String, String>());
            ExecutorService pool = Executors.newFixedThreadPool(48);
            try {
                for (String mine : addresses()) {
                    String net = mine.substring(0, mine.lastIndexOf('.') + 1);
                    for (int i = 1; i < 255; i++) for (final int port : PORTS) {
                        final String ip = net + i;
                        if (ip.equals(mine) && door != null) continue;
                        pool.execute(new Runnable() { public void run() { String s = ask(ip, port); if (s != null) seen.put(ip + ":" + port, s); } });
                    }
                }
                pool.shutdown();
                pool.awaitTermination(9, TimeUnit.SECONDS);
            } catch (InterruptedException e) { /* se queda con lo que encontró */ }
            pool.shutdownNow();
            found = new TreeMap<String, String>(seen);
            searching = false;
        } });
    }
    // {"busy":true,"rooms":[{"at":"192.168.0.5:47817","room":{...}}]}
    public String rooms() {
        StringBuilder s = new StringBuilder("{\"busy\":" + searching + ",\"net\":" + !addresses().isEmpty() + ",\"rooms\":[");
        String sep = "";
        for (Map.Entry<String, String> e : found.entrySet()) { s.append(sep).append("{\"at\":\"").append(e.getKey()).append("\",\"room\":\"").append(e.getValue().replaceAll("[\\x00-\\x1f]", " ").replace("\"", "\\\"")).append("\"}"); sep = ","; }
        return s.append("]}").toString();
    }
    static String ask(String ip, int port) {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress(ip, port), 450);
            s.setSoTimeout(1200);
            s.getOutputStream().write(("GET /sala HTTP/1.1\r\nHost: " + ip + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            InputStream in = new BufferedInputStream(s.getInputStream());
            String[] head = header(in);
            if (head == null || !head[0].contains(" 200")) return null;
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            for (int q; b.size() < 1024 && (q = in.read()) >= 0; ) b.write(q);
            String body = b.toString("UTF-8").trim();
            // Solo objetos JSON planos y con la marca del juego: es lo que termina en la página.
            return body.matches("\\{\"cota17\":1,[^<>{}\\\\]*\\}") ? body : null;
        } catch (IOException e) { return null; } finally { try { s.close(); } catch (IOException e) { /* ya estaba */ } }
    }
    static List<String> addresses() {
        List<String> wifi = new ArrayList<String>(), rest = new ArrayList<String>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback() || n.isPointToPoint()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses()))
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        String name = n.getName();
                        // wlan y ap: wifi y zona compartida. Lo de datos móviles (rmnet, ccmni) no sirve.
                        if (name.startsWith("wl") || name.startsWith("ap") || name.startsWith("swlan")) wifi.add(a.getHostAddress());
                        else if (!name.startsWith("rmnet") && !name.startsWith("ccmni") && !name.startsWith("tun")) rest.add(a.getHostAddress());
                    }
            }
        } catch (IOException e) { /* sin red */ }
        wifi.addAll(rest);
        return wifi.size() > 3 ? wifi.subList(0, 3) : wifi;
    }
    private static String base64(byte[] d) {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int v = (d[i] & 255) << 16 | (i + 1 < d.length ? (d[i + 1] & 255) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 255 : 0);
            s.append(abc.charAt(v >> 18)).append(abc.charAt(v >> 12 & 63)).append(i + 1 < d.length ? abc.charAt(v >> 6 & 63) : '=').append(i + 2 < d.length ? abc.charAt(v & 63) : '=');
        }
        return s.toString();
    }
}

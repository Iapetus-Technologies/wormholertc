// Copyright (c) 2025-2026 Iapetus Technologies LLC
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// server.js - Wormhole-RTC server entry point
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const os = require('os');

if (!require("node:fs").existsSync(path.join(__dirname,"dist","sw.js"))) require("./scripts/build");
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path:'/v2', maxPayload:65536 });

const PORT = Number(process.env.PORT || 8001);
app.use((req,res,next) => {
    if (!req.path.startsWith('/status')) {
        res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; media-src 'self' blob:");
    }
    res.set('Cache-Control','no-store');
    next();
});

let activeWsConnections = 0;
let totalWsConnections = 0;

function formatUptime(seconds) {
    const total = Math.floor(seconds);
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return `${days}d ${hours}h ${minutes}m ${secs}s`;
}

function getStatusPayload() {
    return {
        appName: 'Wormhole-RTC',
        version: require('./package.json').version,
        retentionMode: 'none',
        uptimeSeconds: Math.floor(process.uptime()),
        uptimeHuman: formatUptime(process.uptime()),
        systemLoad: {
            oneMinute: os.loadavg()[0],
            fiveMinute: os.loadavg()[1],
            fifteenMinute: os.loadavg()[2]
        },
        websocket: {
            activeConnections: activeWsConnections,
            totalConnectionsSinceRestart: totalWsConnections
        },
        mailboxes: {
            active: mailboxes.size
        },
        nowIso: new Date().toISOString()
    };
}

// Serve the primary UI at root.
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Keep backward compatibility for old link paths.
app.get('/wormhole-rtc', (req, res) => {
    res.redirect(302, '/');
});

// No-retention status API (aggregate metrics only; no identifiers).
app.get('/api/status', (req, res) => {
    res.json(getStatusPayload());
});

// Branded status dashboard.
app.get('/status', (req, res) => {
    res.sendFile(path.join(__dirname, 'status.html'));
});

app.get('/sw.js', (req, res) => res.sendFile(path.join(__dirname, 'dist', 'sw.js')));
app.use('/dist', express.static(path.join(__dirname,'dist')));
app.use('/assets', express.static(path.join(__dirname,'assets')));
app.get('/app.css', (req,res) => res.sendFile(path.join(__dirname,'app.css')));

// Only the public locator reaches the relay. No message history or late joins.
const mailboxes = new Map();
wss.on('connection', (ws, req) => {
    activeWsConnections++;
    totalWsConnections++;
    let room, bytes = 0, count = 0;
    const expiry = setTimeout(() => ws.terminate(), 300000);
    ws.on('close', () => {
        clearTimeout(expiry);
        activeWsConnections--;
        if (room && mailboxes.get(room.id) === room) {
            mailboxes.delete(room.id);
            room.peer?.close();
            room.host?.close();
        }
    });
    ws.on('error', () => ws.terminate());
    if (activeWsConnections > 2048 || req.headers.origin !==
        (req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted ? 'https://' : 'http://') + req.headers.host) {
        return ws.close(1008);
    }
    ws.on('message', (data, binary) => {
        bytes += data.length;
        if (binary || ++count > 256 || bytes > 524288) return ws.close(1008);
        if (!room) {
            let bind;
            try { bind = JSON.parse(data.toString()); } catch { return ws.close(1008); }
            const id = bind?.bind;
            if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{22}$/.test(id)) return ws.close(1008);
            // Either side may finish reloading first. Keep recovery rooms
            // separate from invitations and never accept a second same-role bind.
            const resuming = bind.resume === true;
            const key = resuming ? 'resume/' + id : id;
            const existing = mailboxes.get(key);
            const role = bind.host ? 'host' : 'peer';
            if (typeof bind.host !== 'boolean' || existing?.[role] ||
                (!existing && !resuming && !bind.host)) return ws.close(1008);
            room = existing || { id: key };
            room[role] = ws;
            mailboxes.set(key, room);
            if (!resuming && bind.host) ws.send('{"bound":true}');
            if (room.host && room.peer) room.host.send('{"ready":true}');
            return;
        }
        const other = ws === room.host ? room.peer : room.host;
        if (other?.readyState === WebSocket.OPEN) other.send(data,{binary:false});
        else ws.close(1008);
    });
});

server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Web client available at http://localhost:${PORT}/`);
    console.log(`Status dashboard available at http://localhost:${PORT}/status`);
    console.log('Waiting for clients to connect via WebSockets...');
});


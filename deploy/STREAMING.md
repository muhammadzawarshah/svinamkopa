# Live streaming

The `stream` service in `docker-compose.yml` runs MediaMTX (`mediamtx.yml`).
A broadcaster pushes RTMP to port 1935; guests watch through the website's
`/live-stream/` route (proxied to MediaMTX's HLS port, which is not published).
Every broadcast is recorded to the `stream_recordings` volume.

## Setup (once)

1. Set a broadcast password in the compose environment (`.env` beside
   `docker-compose.yml`). Compose refuses to start without it:

   ```
   STREAM_PUBLISH_PASSWORD=<long random string>
   ```

2. Open TCP port **1935** in the server firewall.
3. Rebuild the web image (the `/live-stream/` proxy is baked in at build time)
   and start everything: `docker compose up -d --build`.

## Going live

Pick a stream key per wedding/event, e.g. `aija-abhi`.

**OBS** → Settings → Stream → Service: *Custom*

- Server: `rtmp://<SERVER-IP>:1935`
- Stream key: `aija-abhi?user=publisher&pass=<STREAM_PUBLISH_PASSWORD>`

**Phone (Larix Broadcaster etc.)**: URL
`rtmp://<SERVER-IP>:1935/aija-abhi?user=publisher&pass=<STREAM_PUBLISH_PASSWORD>`

Set the keyframe interval to 2 seconds.

**Admin** → Wedding settings (or an event):

- Live stream URL: `/live-stream/aija-abhi/index.m3u8`
- Live status: *LIVE now* → Save

The same relative URL works in the mobile app: the API also proxies
`/live-stream/`, and the app resolves relative URLs against the API host.

Guests' pages pick up the LIVE button within ~20 seconds, without reloading.
Players opened before the broadcast starts wait and connect on their own.
Switch back to *Not live* when finished.

## Recordings

Saved as fragmented MP4 under `/recordings/<stream key>/` in the
`stream_recordings` volume:

```
docker cp wedding_studio-stream:/recordings ./recordings
```

Paste a hosted copy's URL into the event's **Recording link**. The admin
upload is capped at 200 MB, so a full ceremony recording usually needs to be
hosted elsewhere (or uploaded to YouTube/Vimeo) rather than uploaded there.

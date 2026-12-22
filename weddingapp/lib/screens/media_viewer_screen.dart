import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../config/app_config.dart';
import '../widgets/media_image.dart';
import '../l10n/i18n.dart';

/// Full-screen viewer for a single photo or video opened from the gallery /
/// family screens. Photos are zoomable; videos play with tap-to-toggle and a
/// scrub bar. Works with both remote URLs and bundled assets.
class MediaViewerScreen extends StatelessWidget {
  const MediaViewerScreen({
    super.key,
    required this.source,
    this.title,
    this.isVideo = false,
  });

  /// Image/video URL or asset path.
  final String source;
  final String? title;
  final bool isVideo;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: title == null
            ? null
            : Text(
                title!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: Colors.white, fontSize: 16),
              ),
      ),
      body: Center(
        child: isVideo
            ? _VideoView(source: source)
            : InteractiveViewer(
                minScale: 0.8,
                maxScale: 4,
                child: MediaImage(source: source, fit: BoxFit.contain),
              ),
      ),
    );
  }
}

class _VideoView extends StatefulWidget {
  const _VideoView({required this.source});

  final String source;

  @override
  State<_VideoView> createState() => _VideoViewState();
}

class _VideoViewState extends State<_VideoView> {
  late final VideoPlayerController _controller;
  bool _ready = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final isRemote = widget.source.startsWith('http');
    _controller = isRemote
        ? VideoPlayerController.networkUrl(
            Uri.parse(AppConfig.resolveMedia(widget.source)),
          )
        : VideoPlayerController.asset(widget.source);
    _controller
        .initialize()
        .then((_) {
          if (!mounted) return;
          setState(() => _ready = true);
          _controller
            ..setLooping(true)
            ..play();
        })
        .catchError((Object e) {
          if (!mounted) return;
          setState(() => _error = tr('This video could not be loaded.'));
        });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _toggle() {
    setState(() {
      _controller.value.isPlaying ? _controller.pause() : _controller.play();
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Text(_error!, style: const TextStyle(color: Colors.white70));
    }
    if (!_ready) {
      return const CircularProgressIndicator(color: Colors.white);
    }
    return GestureDetector(
      onTap: _toggle,
      child: AspectRatio(
        aspectRatio: _controller.value.aspectRatio,
        child: Stack(
          alignment: Alignment.center,
          children: [
            VideoPlayer(_controller),
            VideoProgressIndicator(_controller, allowScrubbing: true),
            // Play/pause overlay icon, shown while paused.
            ValueListenableBuilder<VideoPlayerValue>(
              valueListenable: _controller,
              builder: (context, value, _) {
                if (value.isPlaying) return const SizedBox.shrink();
                return Container(
                  decoration: const BoxDecoration(
                    color: Colors.black45,
                    shape: BoxShape.circle,
                  ),
                  padding: const EdgeInsets.all(12),
                  child: const Icon(
                    Icons.play_arrow,
                    color: Colors.white,
                    size: 48,
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

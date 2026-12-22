import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';

import '../theme/wedding_theme.dart';
import '../l10n/i18n.dart';

/// Floating or embedded audio player button for the wedding background music.
class WeddingAudioPlayer extends StatefulWidget {
  const WeddingAudioPlayer({
    required this.audioUrl,
    this.compact = false,
    super.key,
  });

  final String audioUrl;
  final bool compact;

  @override
  State<WeddingAudioPlayer> createState() => _WeddingAudioPlayerState();
}

class _WeddingAudioPlayerState extends State<WeddingAudioPlayer>
    with SingleTickerProviderStateMixin {
  late final AudioPlayer _player;
  late final AnimationController _animController;

  bool _isPlaying = false;
  bool _isLoading = false;
  bool _hasError = false;

  @override
  void initState() {
    super.initState();
    _player = AudioPlayer();
    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..repeat(reverse: true);

    _player.onPlayerStateChanged.listen((state) {
      if (!mounted) return;
      setState(() {
        _isPlaying = state == PlayerState.playing;
        _isLoading = false;
        if (_isPlaying) {
          _animController.repeat(reverse: true);
        } else {
          _animController.stop();
        }
      });
    });
  }

  @override
  void didUpdateWidget(WeddingAudioPlayer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.audioUrl != widget.audioUrl && _isPlaying) {
      _player.stop();
      setState(() => _isPlaying = false);
    }
  }

  @override
  void dispose() {
    _player.dispose();
    _animController.dispose();
    super.dispose();
  }

  Future<void> _togglePlay() async {
    if (widget.audioUrl.trim().isEmpty) return;

    if (_isPlaying) {
      await _player.pause();
    } else {
      setState(() {
        _isLoading = true;
        _hasError = false;
      });
      try {
        await _player.play(UrlSource(widget.audioUrl));
      } catch (_) {
        if (!mounted) return;
        setState(() {
          _isLoading = false;
          _hasError = true;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.audioUrl.trim().isEmpty) return const SizedBox.shrink();

    if (widget.compact) {
      return IconButton(
        onPressed: _isLoading ? null : _togglePlay,
        icon: _isLoading
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2, color: WeddingColors.rose),
              )
            : Icon(
                _isPlaying ? Icons.music_note : Icons.music_off,
                color: _isPlaying ? WeddingColors.rose : WeddingColors.muted,
              ),
        tooltip: _isPlaying ? tr('Pause wedding music') : tr('Play wedding music'),
      );
    }

    return Container(
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.75),
        borderRadius: BorderRadius.circular(30),
        border: Border.all(color: WeddingColors.rose.withValues(alpha: 0.5), width: 1.5),
        boxShadow: const [
          BoxShadow(
            color: Colors.black38,
            blurRadius: 10,
            offset: Offset(0, 4),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(30),
          onTap: _isLoading ? null : _togglePlay,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                _isLoading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: WeddingColors.rose,
                        ),
                      )
                    : Icon(
                        _isPlaying ? Icons.pause_circle_filled : Icons.play_circle_fill,
                        color: WeddingColors.rose,
                        size: 24,
                      ),
                const SizedBox(width: 8),
                Text(
                  _hasError
                      ? tr('Music offline')
                      : (_isPlaying ? tr('Playing Music') : tr('Play Music')),
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (_isPlaying) ...[
                  const SizedBox(width: 8),
                  AnimatedBuilder(
                    animation: _animController,
                    builder: (context, _) {
                      return Row(
                        mainAxisSize: MainAxisSize.min,
                        children: List.generate(3, (i) {
                          final h = 6.0 + 8.0 * ((_animController.value + i * 0.3) % 1.0);
                          return Container(
                            margin: const EdgeInsets.symmetric(horizontal: 1.5),
                            width: 3,
                            height: h,
                            decoration: BoxDecoration(
                              color: WeddingColors.rose,
                              borderRadius: BorderRadius.circular(2),
                            ),
                          );
                        }),
                      );
                    },
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

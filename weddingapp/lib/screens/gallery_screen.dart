import 'package:flutter/material.dart';

import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/media_image.dart';
import '../widgets/paper_background.dart';
import '../widgets/wedding_sections.dart';
import 'media_viewer_screen.dart';
import '../widgets/animated_emoji.dart';
import '../l10n/i18n.dart';

/// Browse memories by event — the website's `/gallery` picker.
///
/// Only events that actually have an approved, tagged memory are listed, each
/// with one of its own photographs as the cover and a count beside it. The app
/// used to show one flat list of official gallery items here, with no way to
/// reach a single celebration's photographs at all.
class GalleryScreen extends StatefulWidget {
  const GalleryScreen({super.key});

  @override
  State<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends State<GalleryScreen> {
  late Future<({List<WeddingEvent> events, List<GuestUpload> uploads})> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<({List<WeddingEvent> events, List<GuestUpload> uploads})>
  _load() async {
    final results = await Future.wait([
      ApiService.instance.fetchEvents(),
      ApiService.instance.fetchApprovedUploads(),
    ]);
    return (
      events: results[0] as List<WeddingEvent>,
      uploads: results[1] as List<GuestUpload>,
    );
  }

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(tr('Gallery'))),
        body: SafeArea(
          top: false,
          child: Column(
            children: [
              const OfflineBanner(),
              Expanded(
                child:
                    FutureBuilder<
                      ({List<WeddingEvent> events, List<GuestUpload> uploads})
                    >(
                      future: _future,
                      builder: (context, snapshot) {
                        if (snapshot.connectionState ==
                            ConnectionState.waiting) {
                          return const Center(
                            child: CircularProgressIndicator(
                              color: WeddingColors.rose,
                            ),
                          );
                        }
                        final events =
                            snapshot.data?.events ?? const <WeddingEvent>[];
                        final uploads =
                            snapshot.data?.uploads ?? const <GuestUpload>[];

                        final counts = <String, int>{};
                        for (final upload in uploads) {
                          if (upload.eventId.isEmpty) continue;
                          counts[upload.eventId] =
                              (counts[upload.eventId] ?? 0) + 1;
                        }
                        final withPhotos = events
                            .where((event) => (counts[event.id] ?? 0) > 0)
                            .toList();

                        return ListView(
                          padding: const EdgeInsets.only(bottom: 40),
                          children: [
                            _GalleryHero(
                              events: withPhotos.length,
                              memories: uploads.length,
                            ),
                            Padding(
                              padding: const EdgeInsets.fromLTRB(
                                kGutter,
                                32,
                                kGutter,
                                0,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  SectionHeading(
                                    eyebrow: tr('Event galleries'),
                                    title: tr('Choose a moment to explore 📸'),
                                  ),
                                  if (withPhotos.isEmpty)
                                    Text(
                                      tr('No event photos yet — check back after the '
                                      'celebration.'),
                                      style: WeddingType.body,
                                    )
                                  else
                                    for (final event in withPhotos) ...[
                                      _EventCard(
                                        event: event,
                                        count: counts[event.id] ?? 0,
                                        cover: uploads.firstWhere(
                                          (upload) =>
                                              upload.eventId == event.id,
                                          orElse: () => uploads.first,
                                        ),
                                        onTap: () => Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (_) => EventGalleryScreen(
                                              event: event,
                                            ),
                                          ),
                                        ),
                                      ),
                                      const SizedBox(height: 14),
                                    ],
                                ],
                              ),
                            ),
                          ],
                        );
                      },
                    ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// `.gallery-hero` — the one dark band on the page, with the two totals.
class _GalleryHero extends StatelessWidget {
  const _GalleryHero({required this.events, required this.memories});

  final int events;
  final int memories;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(kGutter, 46, kGutter, 40),
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [WeddingColors.gallery, WeddingColors.roseDeep],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Eyebrow(
            tr('Relive the day'),
            color: WeddingColors.white.withValues(alpha: 0.72),
          ),
          const SizedBox(height: 10),
          Text(
            tr('Browse memories by event'),
            style: WeddingType.sectionHeading.copyWith(
              fontSize: 40,
              color: WeddingColors.white,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            tr('Every celebration, every guest and every memory in one beautiful '
            'collection.'),
            style: TextStyle(
              fontFamily: WeddingType.sans,
              fontSize: 14,
              height: 1.6,
              color: WeddingColors.white.withValues(alpha: 0.78),
            ),
          ),
          const SizedBox(height: 22),
          Row(
            children: [
              _Stat(value: events, label: trPlural(events, 'event', 'events')),
              const SizedBox(width: 26),
              _Stat(
                value: memories,
                label: trPlural(memories, 'memory', 'memories'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label});

  final int value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          '$value',
          style: WeddingType.cardTitle.copyWith(
            fontSize: 26,
            color: WeddingColors.white,
          ),
        ),
        const SizedBox(width: 7),
        Text(
          label,
          style: TextStyle(
            fontFamily: WeddingType.sans,
            fontSize: 14.5,
            color: WeddingColors.white.withValues(alpha: 0.72),
          ),
        ),
      ],
    );
  }
}

/// `.gallery-picker-card`
class _EventCard extends StatelessWidget {
  const _EventCard({
    required this.event,
    required this.count,
    required this.cover,
    required this.onTap,
  });

  final WeddingEvent event;
  final int count;
  final GuestUpload cover;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: const BoxDecoration(
          color: WeddingColors.white,
          borderRadius: BorderRadius.all(Radius.circular(22)),
          border: Border.fromBorderSide(BorderSide(color: WeddingColors.line)),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              height: 200,
              width: double.infinity,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  MediaImage(source: cover.fileUrl ?? '', fit: BoxFit.cover),
                  Positioned(
                    top: 12,
                    left: 12,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      color: WeddingColors.white,
                      child: Text(
                        cover.isVideo ? tr('VIDEO COLLECTION') : tr('PHOTO COLLECTION'),
                        style: TextStyle(
                          fontFamily: WeddingType.sans,
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.5,
                          color: WeddingColors.rose,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    event.title,
                    style: WeddingType.cardTitle.copyWith(fontSize: 26),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '$count ${trPlural(count, 'memory', 'memories')}'
                    '${event.date.trim().isEmpty ? '' : ' · ${event.date}'}',
                    style: WeddingType.small,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// One event's approved photographs and videos.
class EventGalleryScreen extends StatefulWidget {
  const EventGalleryScreen({required this.event, super.key});

  final WeddingEvent event;

  @override
  State<EventGalleryScreen> createState() => _EventGalleryScreenState();
}

class _EventGalleryScreenState extends State<EventGalleryScreen> {
  late final Future<List<GuestUpload>> _future = ApiService.instance
      .fetchApprovedForEvent(widget.event.id);

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(widget.event.title)),
        body: SafeArea(
          top: false,
          child: FutureBuilder<List<GuestUpload>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(
                  child: CircularProgressIndicator(color: WeddingColors.rose),
                );
              }
              final items = snapshot.data ?? const <GuestUpload>[];
              if (items.isEmpty) {
                return Center(
                  child: Padding(
                    padding: EdgeInsets.all(kGutter),
                    child: EmojiText(
                      tr('Approved event memories will appear here. ✨'),
                      textAlign: TextAlign.center,
                      style: WeddingType.body,
                    ),
                  ),
                );
              }
              return GridView.builder(
                padding: const EdgeInsets.all(2),
                itemCount: items.length,
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  crossAxisSpacing: 2,
                  mainAxisSpacing: 2,
                ),
                itemBuilder: (context, index) {
                  final item = items[index];
                  return GestureDetector(
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => MediaViewerScreen(
                          source: item.fileUrl!,
                          title: item.caption,
                          isVideo: item.isVideo,
                        ),
                      ),
                    ),
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        MediaImage(source: item.fileUrl!, fit: BoxFit.cover),
                        if (item.isVideo)
                          const Center(
                            child: Icon(
                              Icons.play_circle_fill,
                              size: 44,
                              color: WeddingColors.white,
                            ),
                          ),
                      ],
                    ),
                  );
                },
              );
            },
          ),
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/paper_background.dart';
import '../widgets/wedding_sections.dart';
import 'media_viewer_screen.dart';
import '../l10n/i18n.dart';

/// The itinerary on its own page.
///
/// Draws the same [WeddingItinerary] the wedding's front page does, for the
/// same reason the website has one `.timeline` and not two: a guest who
/// scrolls past the schedule at home and then opens it from the menu must not
/// find a different schedule.
class ItineraryScreen extends StatefulWidget {
  const ItineraryScreen({super.key});

  @override
  State<ItineraryScreen> createState() => _ItineraryScreenState();
}

class _ItineraryScreenState extends State<ItineraryScreen> {
  late final Future<List<WeddingEvent>> _eventsFuture = ApiService.instance
      .fetchEvents();

  /// A link rather than a calendar write: the app asks for no calendar
  /// permission, and the same URL works on every platform.
  void _openGoogleCalendar(WeddingEvent event) {
    final url = Uri.https('calendar.google.com', '/calendar/render', {
      'action': 'TEMPLATE',
      'text': event.title,
      'details': event.description,
      'location': event.venue,
    }).toString();

    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(trArgs('Calendar link: {0}', [url]))));
  }

  bool _isPlayable(String url) {
    final value = url.toLowerCase();
    return value.contains('.m3u8') ||
        value.endsWith('.mp4') ||
        value.endsWith('.mov') ||
        value.endsWith('.webm');
  }

  void _watch(WeddingEvent event) {
    final url = event.watchUrl;
    if (_isPlayable(url)) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) =>
              MediaViewerScreen(source: url, isVideo: true, title: event.title),
        ),
      );
      return;
    }
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(trArgs('Stream URL: {0}', [url]))));
  }

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(tr('Itinerary'))),
        body: SafeArea(
          top: false,
          child: Column(
            children: [
              const OfflineBanner(),
              Expanded(
                child: FutureBuilder<List<WeddingEvent>>(
                  future: _eventsFuture,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting) {
                      return const Center(
                        child: CircularProgressIndicator(
                          color: WeddingColors.rose,
                        ),
                      );
                    }
                    final events = snapshot.data ?? const <WeddingEvent>[];
                    if (events.isEmpty) {
                      return WeddingEmptyState(
                        title: tr('The day, beautifully planned'),
                        emoji: '⏰',
                        message:
                            tr('The hosts have not published the schedule yet. Check back for every moment of the celebration.'),
                        icon: Icons.event_note_rounded,
                      );
                    }
                    return ListView(
                      children: [
                        WeddingItinerary(
                          events: events,
                          onWatch: _watch,
                          onAddToCalendar: _openGoogleCalendar,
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

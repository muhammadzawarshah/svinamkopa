import 'package:flutter/material.dart';

import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/paper_background.dart';
import '../widgets/wedding_sections.dart';

/// The venue on its own page.
///
/// It draws the front page's own `.location-strip` — the rose band with the
/// venue's name in the display serif and the directions link under it — so
/// the two say the same thing in the same voice.
class LocationScreen extends StatefulWidget {
  const LocationScreen({super.key});

  @override
  State<LocationScreen> createState() => _LocationScreenState();
}

class _LocationScreenState extends State<LocationScreen> {
  late final Future<WeddingOverview> _overview =
      ApiService.instance.fetchOverview();

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: const Text('Venue')),
        body: SafeArea(
          top: false,
          child: Column(
            children: [
              const OfflineBanner(),
              Expanded(
                child: FutureBuilder<WeddingOverview>(
                  future: _overview,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting) {
                      return const Center(
                        child: CircularProgressIndicator(color: WeddingColors.rose),
                      );
                    }
                    final info = snapshot.data ?? WeddingOverview.fallback;
                    if (info.venueName.trim().isEmpty &&
                        info.venueAddress.trim().isEmpty) {
                      return const Center(
                        child: Padding(
                          padding: EdgeInsets.all(kGutter),
                          child: Text(
                            'The hosts have not added the venue yet.',
                            textAlign: TextAlign.center,
                            style: WeddingType.body,
                          ),
                        ),
                      );
                    }
                    return ListView(
                      children: [
                        WeddingLocationStrip(
                          overview: info,
                          onDirections: () => _showLink(info.mapUrl),
                        ),
                        if (info.mapUrl.trim().isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.all(kGutter),
                            child: SelectableText(
                              info.mapUrl,
                              style: WeddingType.small,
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

  void _showLink(String url) {
    if (url.trim().isEmpty) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Open this link: $url')),
    );
  }
}

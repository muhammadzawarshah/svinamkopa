import 'package:flutter/material.dart';

import '../config/app_config.dart';
import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/paper_background.dart';
import '../widgets/app_components.dart';
import '../widgets/wedding_audio_player.dart';
import '../widgets/wedding_sections.dart';
import 'admin_dashboard_screen.dart';
import 'chatbot_screen.dart';
import 'family_screen.dart';
import 'gallery_screen.dart';
import 'gift_screen.dart';
import 'itinerary_screen.dart';
import 'location_screen.dart';
import 'media_viewer_screen.dart';
import 'memories_screen.dart';
import 'stream_screen.dart';
import 'studio/studio_landing_screen.dart';
import 'upload_memories_screen.dart';

/// The wedding's front page.
///
/// This is the app's copy of `web/src/app/website/page.tsx`, section for
/// section and in the same order: live banner, hero, action band, intro,
/// itinerary, gallery, family, location, upload, footer. A guest who opened
/// the couple's link on a laptop and then installed the app should recognise
/// the page, not have to learn a second one.
///
/// What it replaced was a grid of square tiles over a darkened photograph —
/// the app's own invention, and the reason the two surfaces looked like
/// different products. The tiles' destinations are all still here: the page
/// leads into them the way the site's nav does, and the menu lists them.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late Future<WeddingOverview> _overviewFuture;
  late Future<List<WeddingEvent>> _eventsFuture;
  late Future<List<GalleryItem>> _galleryFuture;
  late Future<List<FamilyMember>> _familyFuture;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    final api = ApiService.instance;
    _overviewFuture = api.fetchOverview();
    // Asked for together and rendered as they arrive, exactly as the page
    // fetches them in one `Promise.all`. A section whose call fails renders
    // as nothing rather than taking the page down with it.
    _eventsFuture = AppConfig.canShowTile('Itinerary')
        ? api.fetchEvents()
        : Future.value(const <WeddingEvent>[]);
    _galleryFuture = AppConfig.canShowTile('Gallery')
        ? api.fetchGallery()
        : Future.value(const <GalleryItem>[]);
    _familyFuture = AppConfig.canShowTile('Family')
        ? api.fetchFamily()
        : Future.value(const <FamilyMember>[]);
  }

  Future<void> _refresh() async {
    setState(_load);
    await _overviewFuture;
  }

  void _open(Widget screen) {
    Navigator.push(context, MaterialPageRoute(builder: (_) => screen));
  }

  /// `TransportButton` on the site: the couple's own note, shown as written.
  void _showTransport(WeddingOverview overview) {
    final note = overview.transportDescription.trim();
    showDialog<void>(
      context: context,
      builder: (_) => AlertDialog(
        backgroundColor: WeddingColors.white,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(20)),
        ),
        title: const Text('Transport', style: WeddingType.cardTitle),
        content: Text(
          note.isNotEmpty
              ? note
              : 'The hosts have not added transport details yet.',
          style: WeddingType.body,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: RefreshIndicator(
          color: WeddingColors.rose,
          onRefresh: _refresh,
          child: FutureBuilder<WeddingOverview>(
            future: _overviewFuture,
            builder: (context, snapshot) {
              final overview = snapshot.data ?? WeddingOverview.fallback;
              return ListView(
                padding: EdgeInsets.zero,
                children: [
                  _TopBar(overview: overview, onDestination: _openDestination),
                  const OfflineBanner(),
                  if (overview.liveIsActive && overview.streamUrl.isNotEmpty)
                    _LiveBanner(
                      title: overview.liveTitle,
                      onTap: () => _open(const StreamScreen()),
                    ),
                  WeddingHero(
                    overview: overview,
                    onBeginJourney: () => _open(const ItineraryScreen()),
                    onTransport: () => _showTransport(overview),
                    onGift: () => _open(const GiftScreen()),
                    audioPlayer: overview.audioUrl.isEmpty
                        ? null
                        : WeddingAudioPlayer(audioUrl: overview.audioUrl),
                  ),
                  WeddingActionBand(cards: _actionCards(overview)),
                  WeddingIntroBand(weddingDate: overview.weddingDate),
                  FutureBuilder<List<WeddingEvent>>(
                    future: _eventsFuture,
                    builder: (context, snap) => WeddingItinerary(
                      events: snap.data ?? const [],
                      onWatch: (_) => _open(const StreamScreen()),
                    ),
                  ),
                  FutureBuilder<List<GalleryItem>>(
                    future: _galleryFuture,
                    builder: (context, snap) {
                      final items = snap.data ?? const <GalleryItem>[];
                      return WeddingGallerySection(
                        items: items,
                        onOpen: (index) => _open(
                          MediaViewerScreen(
                            source: items[index].imageAsset,
                            title: items[index].title,
                            isVideo: items[index].isVideo,
                          ),
                        ),
                        onBrowseByEvent: () => _open(const GalleryScreen()),
                      );
                    },
                  ),
                  FutureBuilder<List<FamilyMember>>(
                    future: _familyFuture,
                    builder: (context, snap) => WeddingFamilySection(
                      members: snap.data ?? const [],
                      overview: overview,
                    ),
                  ),
                  WeddingLocationStrip(
                    overview: overview,
                    onDirections: () => _open(const LocationScreen()),
                  ),
                  if (AppConfig.canShowTile('Upload Memories'))
                    _UploadBand(
                      onTap: () => _open(const UploadMemoriesScreen()),
                    ),
                  WeddingFooter(overview: overview),
                ],
              );
            },
          ),
        ),
        // `ChatWidget` — the concierge, pinned bottom-right on every page.
        floatingActionButton: FloatingActionButton(
          backgroundColor: WeddingColors.rose,
          foregroundColor: WeddingColors.white,
          shape: const CircleBorder(),
          onPressed: () => _open(const ChatbotScreen()),
          child: const Icon(Icons.chat_bubble_outline),
        ),
      ),
    );
  }

  /// The four promises in the band, minus anything this wedding's package
  /// does not cover.
  List<WeddingActionCard> _actionCards(WeddingOverview overview) {
    return [
      if (AppConfig.canShowTile('Live Stream'))
        WeddingActionCard(
          icon: Icons.sensors,
          title: 'Live ceremony',
          text:
              'Join the celebration from anywhere when the broadcast room opens.',
          action: 'Open live room',
          onTap: () => _open(const StreamScreen()),
        ),
      if (AppConfig.canShowTile('Send Gift'))
        WeddingActionCard(
          icon: Icons.card_giftcard,
          title: 'Send a gift',
          text:
              'Choose your currency and send your blessings — by link, QR code, or bank transfer.',
          action: 'Open gift options',
          onTap: () => _open(const GiftScreen()),
        ),
      if (AppConfig.canShowTile('Social Feed & Reels'))
        WeddingActionCard(
          icon: Icons.photo_camera_outlined,
          title: 'Share Moments',
          text: 'Upload your photos and videos, and be part of our story.',
          action: 'Open memories',
          onTap: () => _open(const MemoriesScreen()),
        ),
      if (AppConfig.canShowTile('Location'))
        WeddingActionCard(
          icon: Icons.place_outlined,
          title: 'Find the venue',
          text: [
            overview.venueName,
            overview.venueAddress,
          ].where((part) => part.trim().isNotEmpty).join(', '),
          action: 'Open map',
          onTap: () => _open(const LocationScreen()),
        ),
    ];
  }

  void _openDestination(String destination) {
    switch (destination) {
      case 'memories':
        _open(const MemoriesScreen());
      case 'itinerary':
        _open(const ItineraryScreen());
      case 'gallery':
        _open(const GalleryScreen());
      case 'family':
        _open(const FamilyScreen());
      case 'location':
        _open(const LocationScreen());
      case 'stream':
        _open(const StreamScreen());
      case 'gift':
        _open(const GiftScreen());
      case 'upload':
        _open(const UploadMemoriesScreen());
      case 'assistant':
        _open(const ChatbotScreen());
      case 'studio':
        _open(const StudioLandingScreen());
      case 'admin':
        _open(
          const AdminDashboardScreen(
            admin: AdminUser(
              name: 'Wedding Organizer',
              role: UserRole.organizer,
              code: '9001',
            ),
          ),
        );
    }
  }
}

/// `.hero .site-header` — the brand and the nav, rebuilt for paper.
///
/// The website's header was written to sit on a dark photograph: white type
/// on translucent glass. On paper every one of those disappears, which the
/// stylesheet says in as many words before rebuilding it in ink and rose. The
/// nav's links become a sheet here, because a phone has no room for a row of
/// them — the same links, in the same order.
class _TopBar extends StatelessWidget {
  const _TopBar({required this.overview, required this.onDestination});

  final WeddingOverview overview;
  final void Function(String destination) onDestination;

  @override
  Widget build(BuildContext context) {
    final initials = [overview.brideName, overview.groomName]
        .map((name) => name.trim().isEmpty ? '' : name.trim()[0].toUpperCase())
        .where((initial) => initial.isNotEmpty)
        .join(' & ');

    return SafeArea(
      bottom: false,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: kGutter, vertical: 18),
        decoration: const BoxDecoration(
          border: Border(bottom: BorderSide(color: Color(0x24C1526A))),
        ),
        child: Row(
          children: [
            const Icon(Icons.flight, size: 20, color: WeddingColors.rose),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                initials.isNotEmpty ? initials : 'A & A',
                style: const TextStyle(
                  fontFamily: WeddingType.serif,
                  fontSize: 21,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 2.1,
                  color: WeddingColors.ink,
                ),
              ),
            ),
            IconButton(
              icon: const Icon(Icons.menu, color: WeddingColors.ink),
              onPressed: () => _openMenu(context),
            ),
          ],
        ),
      ),
    );
  }

  void _openMenu(BuildContext context) {
    const destinations = <({String key, String label, IconData icon})>[
      (key: 'itinerary', label: 'Itinerary', icon: Icons.event_outlined),
      (key: 'gallery', label: 'Gallery', icon: Icons.photo_library_outlined),
      (key: 'memories', label: 'Memories', icon: Icons.dynamic_feed_outlined),
      (
        key: 'upload',
        label: 'Upload memories',
        icon: Icons.file_upload_outlined,
      ),
      (key: 'family', label: 'Couple & family', icon: Icons.groups_outlined),
      (key: 'stream', label: 'Live stream', icon: Icons.sensors),
      (key: 'gift', label: 'Send a gift', icon: Icons.card_giftcard),
      (key: 'location', label: 'Venue & map', icon: Icons.place_outlined),
      (
        key: 'assistant',
        label: 'Ask the assistant',
        icon: Icons.chat_bubble_outline,
      ),
      (
        key: 'admin',
        label: 'Admin dashboard',
        icon: Icons.admin_panel_settings_outlined,
      ),
      // The way back out to the product. The website's brand mark is always a
      // link home; without this the wedding was a one-way door, and a guest
      // who liked it enough to want one of their own had nowhere to go.
      (
        key: 'studio',
        label: 'About Wedding Studio',
        icon: Icons.storefront_outlined,
      ),
    ];

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: WeddingColors.paper,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.all(Radius.circular(20)),
      ),
      builder: (sheetContext) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            for (final destination in destinations)
              if (AppConfig.canShowTile(_tileFor(destination.key)))
                ListTile(
                  leading: Icon(destination.icon, color: WeddingColors.rose),
                  title: Text(
                    destination.label,
                    style: const TextStyle(
                      fontFamily: WeddingType.sans,
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: WeddingColors.ink,
                    ),
                  ),
                  onTap: () {
                    Navigator.pop(sheetContext);
                    onDestination(destination.key);
                  },
                ),
          ],
        ),
      ),
    );
  }

  /// Menu keys back to the tile names [AppConfig.featureForTile] gates on.
  String _tileFor(String key) => switch (key) {
    // Not part of any wedding's package, so never gated by one.
    'studio' => '',
    'memories' => 'Social Feed & Reels',
    'upload' => 'Upload Memories',
    'stream' => 'Live Stream',
    'gift' => 'Send Gift',
    'itinerary' => 'Itinerary',
    'gallery' => 'Gallery',
    'location' => 'Location',
    'family' => 'Family',
    _ => 'AI Assistant',
  };
}

/// `LiveBanner` — shown only while the couple is actually broadcasting.
class _LiveBanner extends StatelessWidget {
  const _LiveBanner({required this.title, required this.onTap});

  final String title;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: WeddingColors.red,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: kGutter,
            vertical: 14,
          ),
          child: Row(
            children: [
              const Icon(Icons.circle, size: 10, color: WeddingColors.white),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  title.trim().isNotEmpty
                      ? 'LIVE — ${title.trim()}'
                      : 'LIVE NOW — Watch the ceremony',
                  style: const TextStyle(
                    fontFamily: WeddingType.sans,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: WeddingColors.white,
                  ),
                ),
              ),
              const Icon(Icons.play_circle_fill, color: WeddingColors.white),
            ],
          ),
        ),
      ),
    );
  }
}

/// `.upload-section` — the site's invitation to add to the story.
class _UploadBand extends StatelessWidget {
  const _UploadBand({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: WeddingColors.white,
      padding: const EdgeInsets.symmetric(
        horizontal: kGutter,
        vertical: kSectionGap,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeading(
            eyebrow: 'Your memories',
            title: 'Share your photos',
          ),
          Text(
            'Anything you upload goes to the couple for approval, then joins '
            'the gallery and the memories feed.',
            style: WeddingType.body,
          ),
          const SizedBox(height: 24),
          HeroPillButton(
            label: 'Upload memories',
            icon: Icons.file_upload_outlined,
            filled: true,
            onPressed: onTap,
          ),
        ],
      ),
    );
  }
}

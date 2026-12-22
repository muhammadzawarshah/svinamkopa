import 'dart:math' as math;
import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../config/app_config.dart';
import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/media_image.dart';
import '../widgets/paper_background.dart';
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
import '../widgets/animated_emoji.dart';
import '../config/legal_links.dart';
import '../l10n/i18n.dart';

/// The wedding's front page, as a guest meets it after joining.
///
/// The top of the page borrows the product landing page's language: the
/// couple's photograph full-bleed under a wine gradient, the names large and
/// white, and a "save the date" card that overlaps the photograph's foot. The
/// sections below it (itinerary, gallery, family, location, footer) are the
/// same widgets the dedicated screens draw, so a guest sees one set of them.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

/// The landing page's wine and blush, used only on this page.
const _wine = Color(0xFF3E4832);
const _wineDeep = Color(0xFF2C3226);
const _wineBright = Color(0xFF44483B);
const _blush = Color(0xFFBFC4AE);

class _HomeScreenState extends State<HomeScreen> {
  late Future<WeddingOverview> _overviewFuture;
  late Future<List<WeddingEvent>> _eventsFuture;
  late Future<List<GalleryItem>> _galleryFuture;
  late Future<List<FamilyMember>> _familyFuture;

  /// Status-bar icons are light over the photograph and dark once the page has
  /// scrolled onto paper, where light icons would vanish.
  final _scroll = ScrollController();
  bool _onPaper = false;
  double _heroHeight = 620;

  @override
  void initState() {
    super.initState();
    _load();
    _scroll.addListener(_trackStatusBar);
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _trackStatusBar() {
    final onPaper = _scroll.offset > _heroHeight - 70;
    if (onPaper != _onPaper) setState(() => _onPaper = onPaper);
  }

  void _load() {
    final api = ApiService.instance;
    _overviewFuture = api.fetchOverview();
    // Asked for together and rendered as they arrive. A section whose call
    // fails renders as nothing rather than taking the page down with it.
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

  /// The couple's own transport note, shown as written.
  void _showTransport(WeddingOverview overview) {
    final note = overview.transportDescription.trim();
    showDialog<void>(
      context: context,
      builder: (_) => AlertDialog(
        backgroundColor: WeddingColors.white,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(20)),
        ),
        title: Text(tr('Transport'), style: WeddingType.cardTitle),
        content: Text(
          note.isNotEmpty
              ? note
              : tr('The hosts have not added transport details yet.'),
          style: WeddingType.body,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(tr('Close')),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    _heroHeight = _CinematicHero.heightFor(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: (_onPaper ? SystemUiOverlayStyle.dark : SystemUiOverlayStyle.light)
          .copyWith(statusBarColor: Colors.transparent),
      child: PaperBackground(
        child: Scaffold(
          backgroundColor: Colors.transparent,
          body: RefreshIndicator(
            color: WeddingColors.rose,
            onRefresh: _refresh,
            child: FutureBuilder<WeddingOverview>(
              future: _overviewFuture,
              builder: (context, snapshot) {
                final overview = snapshot.data ?? WeddingOverview.fallback;
                final actions = _quickActions(overview);
                return ListView(
                  controller: _scroll,
                  padding: EdgeInsets.zero,
                  children: [
                    _CinematicHero(
                      overview: overview,
                      onMenu: () => _showDestinationsMenu(
                        context,
                        overview,
                        _openDestination,
                      ),
                      onOpenFeeds: AppConfig.canShowTile('Memories')
                          ? () => _open(const MemoriesScreen())
                          : null,
                      onBeginJourney: () => _open(const ItineraryScreen()),
                      onTransport: () => _showTransport(overview),
                      onGift: () => _open(const GiftScreen()),
                      liveBanner:
                          overview.liveIsActive && overview.streamUrl.isNotEmpty
                          ? _LivePill(
                              title: overview.liveTitle,
                              onTap: () => _open(const StreamScreen()),
                            )
                          : null,
                    ),
                    _SaveTheDateCard(
                      overview: overview,
                      onOpenFeeds: AppConfig.canShowTile('Memories')
                          ? () => _open(const MemoriesScreen())
                          : null,
                      audioPlayer: overview.audioUrl.isEmpty
                          ? null
                          : WeddingAudioPlayer(
                              audioUrl: overview.audioUrl,
                              compact: true,
                            ),
                    ),
                    const OfflineBanner(),
                    if (actions.isNotEmpty) _QuickActions(actions: actions),
                    const _StoryCard(),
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
                      _UploadCard(
                        photo: _heroPhoto(overview, second: true),
                        onTap: () => _open(const UploadMemoriesScreen()),
                      ),
                    WeddingFooter(
                      overview: overview,
                      onLegal: (page) => openLegalPage(
                        context,
                        switch (page) {
                          'privacy' => LegalPage.privacy,
                          'guidelines' => LegalPage.guidelines,
                          _ => LegalPage.terms,
                        },
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
          // The concierge, pinned bottom-right on every page.
          floatingActionButton: DecoratedBox(
            decoration: const BoxDecoration(
              shape: BoxShape.circle,
              boxShadow: [
                BoxShadow(
                  color: Color(0x5560664F),
                  blurRadius: 22,
                  offset: Offset(0, 10),
                ),
              ],
            ),
            child: FloatingActionButton(
              elevation: 0,
              backgroundColor: WeddingColors.rose,
              foregroundColor: WeddingColors.white,
              shape: const CircleBorder(),
              onPressed: () => _open(const ChatbotScreen()),
              child: const Icon(Icons.chat_bubble_outline),
            ),
          ),
        ),
      ),
    );
  }

  /// The four things a guest comes to do, minus anything this wedding's
  /// package does not cover.
  List<_QuickAction> _quickActions(WeddingOverview overview) {
    final venue = [overview.venueName, overview.venueAddress]
        .map((part) => part.trim())
        .where((part) => part.isNotEmpty && part.toLowerCase() != 'null')
        .join(', ');
    return [
      if (AppConfig.canShowTile('Live Stream'))
        _QuickAction(
          icon: Icons.sensors,
          emoji: '🎬',
          title: tr('Live ceremony'),
          text: tr('Join from anywhere when the broadcast room opens.'),
          action: tr('Open live room'),
          onTap: () => _open(const StreamScreen()),
        ),
      if (AppConfig.canShowTile('Send Gift'))
        _QuickAction(
          icon: Icons.card_giftcard,
          emoji: '🎁',
          title: tr('Send a gift'),
          text: tr('Send your blessings by link, QR code or bank transfer.'),
          action: tr('Gift options'),
          onTap: () => _open(const GiftScreen()),
        ),
      if (AppConfig.canShowTile('Social Feed & Reels'))
        _QuickAction(
          icon: Icons.photo_camera_outlined,
          emoji: '📸',
          title: tr('Share moments'),
          text: tr('Upload your photos and videos and be part of our story.'),
          action: tr('Open memories'),
          onTap: () => _open(const MemoriesScreen()),
        ),
      if (AppConfig.canShowTile('Location'))
        _QuickAction(
          icon: Icons.place_outlined,
          emoji: '🌍',
          title: tr('Find the venue'),
          text: venue.isNotEmpty
              ? venue
              : tr('Directions and the address, whenever you need them.'),
          action: tr('Open map'),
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

// ---------------------------------------------------------------- helpers --

/// The couple's own photographs when they have set them. Until then the hero
/// shows the sunset portrait and the upload card a different stock photo, so
/// the page never repeats one picture.
String _heroPhoto(WeddingOverview overview, {bool second = false}) {
  final own = overview.heroPhotoUrl.trim();
  if (!second) {
    return own.isNotEmpty ? own : 'assets/images/guest_home_hero.jpg';
  }
  final other = overview.heroBackgroundUrl.trim();
  if (other.isNotEmpty) return other;
  return own.isNotEmpty ? own : 'assets/images/couple_login.jpg';
}

/// "sara" -> "Sara", "anna maria" -> "Anna Maria".
String _titleCase(String value) => value
    .trim()
    .split(RegExp(r'\s+'))
    .where((word) => word.isNotEmpty)
    .map((word) => word[0].toUpperCase() + word.substring(1))
    .join(' ');

String _initials(WeddingOverview overview) {
  final initials = [overview.brideName, overview.groomName]
      .map((name) => name.trim().isEmpty ? '' : name.trim()[0].toUpperCase())
      .where((initial) => initial.isNotEmpty)
      .join(' & ');
  return initials.isNotEmpty ? initials : tr('A & A');
}

// A getter, not a field, so the text follows a language switch.
List<String> get _months => [
  tr('January'),
  tr('February'),
  tr('March'),
  tr('April'),
  tr('May'),
  tr('June'),
  tr('July'),
  tr('August'),
  tr('September'),
  tr('October'),
  tr('November'),
  tr('December'),
];

/// "2026-07-18" -> "18 July 2026"; anything unparseable is shown as written.
String _prettyDate(String raw) {
  final parsed = DateTime.tryParse(raw.trim());
  if (parsed == null) return raw.trim();
  return '${parsed.day} ${_months[parsed.month - 1]} ${parsed.year}';
}

/// Whole calendar days until the wedding, or null once it has happened.
int? _daysUntil(String raw) {
  final target = DateTime.tryParse(raw.trim());
  if (target == null) return null;
  final today = DateTime.now();
  final left = DateTime.utc(
    target.year,
    target.month,
    target.day,
  ).difference(DateTime.utc(today.year, today.month, today.day)).inDays;
  return left > 0 ? left : null;
}

bool _isWeddingDatePassed(String raw) {
  final target = DateTime.tryParse(raw.trim());
  if (target == null) return false;
  final today = DateTime.now();
  final left = DateTime.utc(
    target.year,
    target.month,
    target.day,
  ).difference(DateTime.utc(today.year, today.month, today.day)).inDays;
  return left <= 0;
}

/// A frosted, translucent surface for controls that sit on the photograph.
class _Glass extends StatelessWidget {
  const _Glass({required this.child, this.padding = EdgeInsets.zero});

  static const double radius = 999;

  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.14),
            borderRadius: BorderRadius.circular(radius),
            border: Border.all(color: Colors.white.withValues(alpha: 0.28)),
          ),
          child: child,
        ),
      ),
    );
  }
}

// ------------------------------------------------------------------- hero --

class _CinematicHero extends StatelessWidget {
  const _CinematicHero({
    required this.overview,
    required this.onMenu,
    required this.onBeginJourney,
    required this.onTransport,
    required this.onGift,
    this.onOpenFeeds,
    this.liveBanner,
  });

  final WeddingOverview overview;
  final VoidCallback onMenu;
  final VoidCallback onBeginJourney;
  final VoidCallback onTransport;
  final VoidCallback onGift;
  final VoidCallback? onOpenFeeds;
  final Widget? liveBanner;

  // A getter, not a field, so the text follows a language switch.
  static String get _defaultTagline =>
      tr('A celebration of two families, one journey, and every guest joining us '
      'from near and far. 💕');

  static double heightFor(BuildContext context) =>
      math.max(MediaQuery.sizeOf(context).height * 0.86, 620.0);

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final topInset = MediaQuery.paddingOf(context).top;
    final height = heightFor(context);

    final bride = overview.brideName.trim().isNotEmpty
        ? _titleCase(overview.brideName)
        : tr('Aija');
    final groom = overview.groomName.trim().isNotEmpty
        ? _titleCase(overview.groomName)
        : tr('Abhi');
    final eyebrow = overview.heroEyebrow.trim().isNotEmpty
        ? overview.heroEyebrow.trim()
        : tr('Passport Invitation');
    final tagline = overview.heroTagline.trim().isNotEmpty
        ? overview.heroTagline.trim()
        : _defaultTagline;
    final cta = overview.heroCtaLabel.trim().isNotEmpty
        ? overview.heroCtaLabel.trim()
        : tr('Begin the journey');

    final nameSize = (size.width * 0.15).clamp(46.0, 66.0);
    final nameStyle = TextStyle(
      fontFamily: WeddingType.serif,
      fontSize: nameSize,
      fontWeight: FontWeight.w500,
      height: 1.02,
      letterSpacing: nameSize * -0.025,
      color: Colors.white,
      shadows: const [Shadow(color: Color(0x66000000), blurRadius: 24)],
    );

    return SizedBox(
      height: height,
      child: Stack(
        fit: StackFit.expand,
        children: [
          MediaImage(source: _heroPhoto(overview), fit: BoxFit.cover),
          // Wine wash: a touch at the top for the bar, clear through the
          // faces, deep at the foot where the names sit.
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                stops: [0, 0.22, 0.48, 0.78, 1],
                colors: [
                  Color(0xB32C3226),
                  Color(0x1A2C3226),
                  Color(0x333E4832),
                  Color(0xD93E4832),
                  Color(0xFA2C3226),
                ],
              ),
            ),
          ),

          // Brand and menu.
          Positioned(
            top: topInset + 10,
            left: kGutter,
            right: kGutter - 6,
            child: Row(
              children: [
                const Icon(Icons.flight, size: 20, color: _blush),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    _initials(overview),
                    style: TextStyle(
                      fontFamily: WeddingType.serif,
                      fontSize: 21,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 2.1,
                      color: Colors.white,
                    ),
                  ),
                ),
                if (onOpenFeeds != null) ...[
                  _Glass(
                    child: Material(
                      color: Colors.transparent,
                      child: InkWell(
                        onTap: onOpenFeeds,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 10,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.dynamic_feed_rounded,
                                size: 18,
                                color: Colors.white,
                              ),
                              const SizedBox(width: 6),
                              Text(
                                tr('Feeds'),
                                style: WeddingType.button.copyWith(
                                  fontSize: 13.5,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
                _Glass(
                  child: IconButton(
                    onPressed: onMenu,
                    icon: const Icon(Icons.menu, color: Colors.white),
                    tooltip: tr('Menu'),
                  ),
                ),
              ],
            ),
          ),

          if (liveBanner != null)
            Positioned(
              top: topInset + 74,
              left: kGutter,
              right: kGutter,
              child: Align(alignment: Alignment.centerLeft, child: liveBanner),
            ),

          // The invitation.
          Positioned(
            left: kGutter,
            right: kGutter,
            bottom: 76,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _Glass(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 8,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.flight, size: 13, color: _blush),
                      const SizedBox(width: 8),
                      Text(
                        eyebrow.toUpperCase(),
                        style: WeddingType.eyebrow.copyWith(
                          color: Colors.white,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(text: bride),
                      TextSpan(
                        text: '\n& ',
                        style: nameStyle.copyWith(
                          fontStyle: FontStyle.italic,
                          fontWeight: FontWeight.w400,
                          color: _blush,
                        ),
                      ),
                      TextSpan(text: groom),
                    ],
                  ),
                  style: nameStyle,
                ),
                const SizedBox(height: 16),
                Text(
                  tagline,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: WeddingType.sans,
                    fontSize: 15.5,
                    height: 1.55,
                    color: Colors.white.withValues(alpha: 0.88),
                  ),
                ),
                const SizedBox(height: 24),
                _PrimaryPill(label: cta, onTap: onBeginJourney),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: _GlassPill(
                        label: tr('Transport'),
                        icon: Icons.directions_bus_outlined,
                        onTap: onTransport,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _GlassPill(
                        label: tr('Send a gift'),
                        icon: Icons.card_giftcard,
                        onTap: onGift,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// White pill with rose type: the page's one primary action.
class _PrimaryPill extends StatelessWidget {
  const _PrimaryPill({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: 56,
      child: Material(
        color: Colors.white,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: Row(
              children: [
                const Icon(Icons.flight, size: 19, color: WeddingColors.rose),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    label,
                    style: WeddingType.button.copyWith(
                      fontSize: 15,
                      color: WeddingColors.rose,
                    ),
                  ),
                ),
                const Icon(
                  Icons.arrow_forward,
                  size: 20,
                  color: WeddingColors.rose,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _GlassPill extends StatelessWidget {
  const _GlassPill({
    required this.label,
    required this.icon,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return _Glass(
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          child: SizedBox(
            height: 50,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, size: 18, color: Colors.white),
                const SizedBox(width: 9),
                Flexible(
                  child: Text(
                    label,
                    overflow: TextOverflow.ellipsis,
                    style: WeddingType.button.copyWith(
                      fontSize: 14,
                      color: Colors.white,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Shown only while the couple is actually broadcasting.
class _LivePill extends StatelessWidget {
  const _LivePill({required this.title, required this.onTap});

  final String title;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: WeddingColors.red,
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.circle, size: 9, color: Colors.white),
              const SizedBox(width: 9),
              Flexible(
                child: Text(
                  title.trim().isNotEmpty
                      ? trArgs('LIVE · {0}', [title.trim()])
                      : tr('LIVE NOW · Watch the ceremony'),
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: WeddingType.sans,
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: Colors.white,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              const Icon(Icons.play_circle_fill, size: 18, color: Colors.white),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------- save the date --

/// White card pulled up over the photograph's foot: the date, the venue and,
/// while the day is still ahead, how many days are left.
class _SaveTheDateCard extends StatelessWidget {
  const _SaveTheDateCard({
    required this.overview,
    this.audioPlayer,
    this.onOpenFeeds,
  });

  final WeddingOverview overview;
  final Widget? audioPlayer;
  final VoidCallback? onOpenFeeds;

  @override
  Widget build(BuildContext context) {
    final rawDate = overview.weddingDate.trim();
    final venue = overview.venueName.trim().toLowerCase() == 'null'
        ? ''
        : overview.venueName.trim();
    final days = rawDate.isEmpty ? null : _daysUntil(rawDate);
    final datePassed = rawDate.isNotEmpty && _isWeddingDatePassed(rawDate);

    return Transform.translate(
      offset: const Offset(0, -44),
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: kGutter),
        padding: const EdgeInsets.fromLTRB(22, 20, 16, 20),
        decoration: BoxDecoration(
          color: WeddingColors.white,
          borderRadius: BorderRadius.circular(24),
          boxShadow: const [
            BoxShadow(
              color: Color(0x332C3226),
              blurRadius: 34,
              offset: Offset(0, 14),
            ),
          ],
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  EmojiText(
                    datePassed && onOpenFeeds != null
                        ? tr('MEMORIES FEED ✨')
                        : rawDate.isNotEmpty
                        ? tr('SAVE THE DATE ⏰')
                        : tr('YOU ARE INVITED 💌'),
                    style: WeddingType.eyebrow.copyWith(fontSize: 12),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    rawDate.isNotEmpty
                        ? _prettyDate(rawDate)
                        : tr('Date to be announced'),
                    style: TextStyle(
                      fontFamily: WeddingType.serif,
                      fontSize: 22,
                      fontWeight: FontWeight.w600,
                      height: 1.15,
                      color: WeddingColors.ink,
                    ),
                  ),
                  if (venue.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        const Icon(
                          Icons.place_outlined,
                          size: 15,
                          color: WeddingColors.rose,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            venue,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: WeddingType.small.copyWith(
                              color: WeddingColors.muted,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
            ?audioPlayer,
            if (days != null) ...[
              const SizedBox(width: 8),
              Container(
                width: 78,
                height: 78,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [WeddingColors.rose, WeddingColors.roseDeep],
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      '$days',
                      style: TextStyle(
                        fontFamily: WeddingType.serif,
                        fontSize: 26,
                        fontWeight: FontWeight.w600,
                        height: 1,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      days == 1 ? tr('DAY TO GO') : tr('DAYS TO GO'),
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 9,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.1,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
            ] else if (datePassed && onOpenFeeds != null) ...[
              const SizedBox(width: 8),
              Material(
                color: Colors.transparent,
                shape: const CircleBorder(),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: onOpenFeeds,
                  child: Ink(
                    width: 78,
                    height: 78,
                    decoration: const BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [WeddingColors.rose, WeddingColors.roseDeep],
                      ),
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(
                          Icons.dynamic_feed_rounded,
                          size: 24,
                          color: Colors.white,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          tr('FEEDS'),
                          style: TextStyle(
                            fontFamily: WeddingType.sans,
                            fontSize: 9.5,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1.1,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ] else
              Container(
                width: 56,
                height: 56,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  color: WeddingColors.paperDeep,
                ),
                alignment: Alignment.center,
                child: const AnimatedEmoji('💖', size: 36),
              ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------- quick actions --

class _QuickAction {
  const _QuickAction({
    required this.icon,
    required this.emoji,
    required this.title,
    required this.text,
    required this.action,
    required this.onTap,
  });

  final IconData icon;

  /// Shown animated at the top of the card.
  final String emoji;
  final String title;
  final String text;
  final String action;
  final VoidCallback onTap;
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({required this.actions});

  final List<_QuickAction> actions;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var i = 0; i < actions.length; i += 2) {
      final pair = actions.skip(i).take(2).toList();
      rows.add(
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(child: _QuickActionCard(action: pair[0])),
              const SizedBox(width: 14),
              Expanded(
                child: pair.length > 1
                    ? _QuickActionCard(action: pair[1])
                    : const SizedBox.shrink(),
              ),
            ],
          ),
        ),
      );
      if (i + 2 < actions.length) rows.add(const SizedBox(height: 14));
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(kGutter, 0, kGutter, 44),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Eyebrow(tr('Your wedding passport')),
          const SizedBox(height: 10),
          Text.rich(
            TextSpan(
              children: [
                TextSpan(text: tr('Everything you need, ')),
                TextSpan(
                  text: tr('in one place. '),
                  style: WeddingType.sectionHeading.copyWith(
                    fontSize: 30,
                    fontStyle: FontStyle.italic,
                    fontWeight: FontWeight.w400,
                    color: WeddingColors.rose,
                  ),
                ),
                const WidgetSpan(
                  alignment: PlaceholderAlignment.middle,
                  child: AnimatedEmoji('✨', size: 34),
                ),
              ],
            ),
            style: WeddingType.sectionHeading.copyWith(
              fontSize: 30,
              height: 1.15,
            ),
          ),
          const SizedBox(height: 22),
          ...rows,
        ],
      ),
    );
  }
}

class _QuickActionCard extends StatelessWidget {
  const _QuickActionCard({required this.action});

  final _QuickAction action;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: WeddingColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(22),
        side: const BorderSide(color: WeddingColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: action.onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 56,
                height: 56,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  color: WeddingColors.paperDeep,
                ),
                child: AnimatedEmoji(action.emoji, size: 40),
              ),
              const SizedBox(height: 16),
              Text(
                action.title,
                style: TextStyle(
                  fontFamily: WeddingType.sans,
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: WeddingColors.ink,
                ),
              ),
              const SizedBox(height: 6),
              EmojiText(
                action.text,
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: WeddingType.small.copyWith(
                  height: 1.45,
                  color: WeddingColors.muted,
                ),
              ),
              const Spacer(),
              const SizedBox(height: 14),
              Row(
                children: [
                  Flexible(
                    child: Text(
                      action.action,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: WeddingType.sans,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: WeddingColors.rose,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  const Icon(
                    Icons.arrow_forward,
                    size: 15,
                    color: WeddingColors.rose,
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ------------------------------------------------------------- story card --

/// The couple's note to their guests, on the landing page's wine.
class _StoryCard extends StatelessWidget {
  const _StoryCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.fromLTRB(kGutter, 0, kGutter, 8),
      padding: const EdgeInsets.fromLTRB(26, 30, 26, 30),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [_wineBright, _wine, _wineDeep],
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x403E4832),
            blurRadius: 30,
            offset: Offset(0, 14),
          ),
        ],
      ),
      child: Column(
        children: [
          Icon(
            Icons.format_quote_rounded,
            size: 40,
            color: _blush.withValues(alpha: 0.55),
          ),
          const SizedBox(height: 6),
          EmojiText(
            tr('The best journeys lead to forever 💍'),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: WeddingType.serif,
              fontStyle: FontStyle.italic,
              fontSize: 17,
              color: _blush,
            ),
          ),
          const SizedBox(height: 16),
          Text(
            tr('Your digital passport to the ceremony, celebration, stream, and '
            'shared memories.'),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: WeddingType.serif,
              fontSize: 22,
              height: 1.4,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 40,
                height: 1,
                color: _blush.withValues(alpha: 0.5),
              ),
              const SizedBox(width: 12),
              const Icon(Icons.favorite, size: 14, color: _blush),
              const SizedBox(width: 12),
              Container(
                width: 40,
                height: 1,
                color: _blush.withValues(alpha: 0.5),
              ),
            ],
          ),
          const SizedBox(height: 14),
          EmojiText(
            tr('Thank you for being part of our story! 💖'),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: WeddingType.sans,
              fontSize: 14.5,
              color: Colors.white.withValues(alpha: 0.78),
            ),
          ),
        ],
      ),
    );
  }
}

// ------------------------------------------------------------ upload card --

/// The invitation to add to the story, over one of the couple's photographs.
class _UploadCard extends StatelessWidget {
  const _UploadCard({required this.photo, required this.onTap});

  final String photo;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(kGutter, 44, kGutter, 52),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(28),
        child: Stack(
          children: [
            Positioned.fill(
              child: MediaImage(source: photo, fit: BoxFit.cover),
            ),
            const Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.bottomLeft,
                    end: Alignment.topRight,
                    colors: [
                      Color(0xF22C3226),
                      Color(0xB33E4832),
                      Color(0x403E4832),
                    ],
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 34, 24, 26),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    tr('YOUR MEMORIES'),
                    style: WeddingType.eyebrow.copyWith(color: _blush),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    tr('Share your\nperspective'),
                    style: TextStyle(
                      fontFamily: WeddingType.serif,
                      fontSize: 32,
                      height: 1.1,
                      fontWeight: FontWeight.w500,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 12),
                  EmojiText(
                    tr('Anything you upload goes to the couple for approval, then '
                    'joins the gallery and the memories feed. ✨'),
                    style: TextStyle(
                      fontFamily: WeddingType.sans,
                      fontSize: 14,
                      height: 1.55,
                      color: Colors.white.withValues(alpha: 0.85),
                    ),
                  ),
                  const SizedBox(height: 22),
                  Material(
                    color: Colors.white,
                    shape: const StadiumBorder(),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: onTap,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 22,
                          vertical: 14,
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.file_upload_outlined,
                              size: 18,
                              color: WeddingColors.rose,
                            ),
                            const SizedBox(width: 10),
                            Text(
                              tr('Upload memories'),
                              style: WeddingType.button.copyWith(
                                fontSize: 14,
                                color: WeddingColors.rose,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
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

// ------------------------------------------------------------------- menu --

void _showDestinationsMenu(
  BuildContext context,
  WeddingOverview overview,
  void Function(String destination) onDestination,
) {
  // What a guest comes here to do, as a grid.
  final primary = <({String key, String label, IconData icon})>[
    (key: 'itinerary', label: tr('Itinerary'), icon: Icons.event_outlined),
    (key: 'gallery', label: tr('Gallery'), icon: Icons.photo_library_outlined),
    (key: 'memories', label: tr('Memories'), icon: Icons.dynamic_feed_outlined),
    (key: 'upload', label: tr('Upload'), icon: Icons.file_upload_outlined),
    (key: 'family', label: tr('Family'), icon: Icons.groups_outlined),
    (key: 'stream', label: tr('Live stream'), icon: Icons.sensors),
    (key: 'gift', label: tr('Send a gift'), icon: Icons.card_giftcard),
    (key: 'location', label: tr('Venue & map'), icon: Icons.place_outlined),
    (key: 'assistant', label: tr('Assistant'), icon: Icons.chat_bubble_outline),
  ];
  // Everything else, quieter, under the grid.
  final secondary = <({String key, String label, IconData icon})>[
    // The way back out to the product, for a guest who wants one of their own.
    (
      key: 'studio',
      label: tr('About Svinamkopa'),
      icon: Icons.storefront_outlined,
    ),
    (
      key: 'admin',
      label: tr('Admin dashboard'),
      icon: Icons.admin_panel_settings_outlined,
    ),
  ];

  final bride = overview.brideName.trim().isNotEmpty
      ? _titleCase(overview.brideName)
      : tr('Aija');
  final groom = overview.groomName.trim().isNotEmpty
      ? _titleCase(overview.groomName)
      : tr('Abhi');

  showModalBottomSheet<void>(
    context: context,
    backgroundColor: WeddingColors.paper,
    isScrollControlled: true,
    showDragHandle: false,
    clipBehavior: Clip.antiAlias,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (sheetContext) {
      void go(String key) {
        Navigator.pop(sheetContext);
        onDestination(key);
      }

      final tiles = [
        for (final item in primary)
          if (AppConfig.canShowTile(_tileFor(item.key))) item,
      ];
      final extras = [
        for (final item in secondary)
          if (AppConfig.canShowTile(_tileFor(item.key))) item,
      ];

      return ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(sheetContext).height * 0.88,
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _MenuHeader(
                bride: bride,
                groom: groom,
                initials: _initials(overview),
                onClose: () => Navigator.pop(sheetContext),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 22, 18, 8),
                child: GridView.count(
                  crossAxisCount: 3,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  padding: EdgeInsets.zero,
                  mainAxisSpacing: 12,
                  crossAxisSpacing: 12,
                  childAspectRatio: 0.98,
                  children: [
                    for (final item in tiles)
                      _MenuTile(
                        icon: item.icon,
                        label: item.label,
                        onTap: () => go(item.key),
                      ),
                  ],
                ),
              ),
              if (extras.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 10, 18, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(left: 4, bottom: 8),
                        child: Text(
                          'MORE',
                          style: WeddingType.eyebrow.copyWith(
                            fontSize: 12,
                            color: WeddingColors.muted,
                          ),
                        ),
                      ),
                      DecoratedBox(
                        decoration: BoxDecoration(
                          color: WeddingColors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: WeddingColors.line),
                        ),
                        child: Column(
                          children: [
                            for (var i = 0; i < extras.length; i++) ...[
                              if (i > 0)
                                const Divider(
                                  height: 1,
                                  indent: 56,
                                  color: WeddingColors.line,
                                ),
                              _MenuRow(
                                icon: extras[i].icon,
                                label: extras[i].label,
                                onTap: () => go(extras[i].key),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              SizedBox(height: MediaQuery.paddingOf(sheetContext).bottom + 20),
            ],
          ),
        ),
      );
    },
  );
}

/// The sheet's head: the couple on the landing page's wine.
class _MenuHeader extends StatelessWidget {
  const _MenuHeader({
    required this.bride,
    required this.groom,
    required this.initials,
    required this.onClose,
  });

  final String bride;
  final String groom;
  final String initials;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 12, 12, 22),
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [_wineBright, _wine, _wineDeep],
        ),
      ),
      child: Column(
        children: [
          Container(
            width: 40,
            height: 4,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.35),
              borderRadius: BorderRadius.circular(4),
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Container(
                width: 52,
                height: 52,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: Colors.white.withValues(alpha: 0.12),
                  border: Border.all(color: _blush.withValues(alpha: 0.6)),
                ),
                child: Text(
                  initials.replaceAll(' ', ''),
                  style: TextStyle(
                    fontFamily: WeddingType.serif,
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    EmojiText(
                      tr('YOUR WEDDING PASSPORT ✈️'),
                      style: WeddingType.eyebrow.copyWith(
                        fontSize: 11,
                        color: _blush,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(text: '$bride '),
                          const TextSpan(
                            text: '&',
                            style: TextStyle(
                              fontStyle: FontStyle.italic,
                              color: _blush,
                            ),
                          ),
                          TextSpan(text: ' $groom'),
                        ],
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: WeddingType.serif,
                        fontSize: 24,
                        fontWeight: FontWeight.w500,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: onClose,
                tooltip: tr('Close'),
                style: IconButton.styleFrom(
                  backgroundColor: Colors.white.withValues(alpha: 0.12),
                ),
                icon: const Icon(Icons.close, color: Colors.white, size: 20),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _MenuTile extends StatelessWidget {
  const _MenuTile({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: WeddingColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: WeddingColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [WeddingColors.rose, WeddingColors.roseDeep],
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: Color(0x337C8069),
                      blurRadius: 12,
                      offset: Offset(0, 5),
                    ),
                  ],
                ),
                child: Icon(icon, size: 21, color: Colors.white),
              ),
              const SizedBox(height: 10),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontFamily: WeddingType.sans,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  height: 1.25,
                  color: WeddingColors.ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MenuRow extends StatelessWidget {
  const _MenuRow({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        child: Row(
          children: [
            Container(
              width: 30,
              height: 30,
              decoration: const BoxDecoration(
                shape: BoxShape.circle,
                color: WeddingColors.paperDeep,
              ),
              child: Icon(icon, size: 16, color: WeddingColors.rose),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                label,
                style: TextStyle(
                  fontFamily: WeddingType.sans,
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: WeddingColors.ink,
                ),
              ),
            ),
            const Icon(
              Icons.chevron_right,
              size: 20,
              color: WeddingColors.muted,
            ),
          ],
        ),
      ),
    );
  }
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

import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../models/feed_models.dart';
import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../services/content_safety.dart';
import '../services/my_uploads.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/feed_post_card.dart';
import '../widgets/media_image.dart';
import '../widgets/paper_background.dart';
import 'media_viewer_screen.dart';
import 'upload_memories_screen.dart';
import '../widgets/animated_emoji.dart';
import '../l10n/i18n.dart';

class MemoriesScreen extends StatefulWidget {
  const MemoriesScreen({this.initialTab = 0, super.key});

  final int initialTab;

  @override
  State<MemoriesScreen> createState() => _MemoriesScreenState();
}

class _MemoriesScreenState extends State<MemoriesScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  late Future<List<GuestUpload>> _approvedFuture;
  late Future<List<GalleryItem>> _galleryFuture;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(
      length: 4,
      vsync: this,
      initialIndex: widget.initialTab.clamp(0, 3),
    );
    _reload();
  }

  void _reload() {
    setState(() {
      _approvedFuture = ApiService.instance.fetchApprovedUploads();
      _galleryFuture = ApiService.instance.fetchGallery();
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          title: Text(tr('Memories & Feed')),
          bottom: TabBar(
            controller: _tabController,
            isScrollable: true,
            indicatorColor: WeddingColors.roseSoft,
            labelColor: WeddingColors.roseSoft,
            unselectedLabelColor: Colors.white70,
            tabs: [
              Tab(icon: Icon(Icons.dynamic_feed), text: tr('Feed')),
              Tab(icon: Icon(Icons.video_library), text: tr('Reels')),
              Tab(icon: Icon(Icons.collections), text: tr('Chapters')),
              Tab(icon: Icon(Icons.person_pin), text: tr('My Uploads')),
            ],
          ),
        ),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: () async {
            await Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const UploadMemoriesScreen()),
            );
            _reload();
          },
          backgroundColor: WeddingColors.rose,
          foregroundColor: WeddingColors.white,
          icon: const Icon(Icons.add_a_photo),
          label: Text(
            tr('Add Memory'),
            style: TextStyle(fontWeight: FontWeight.bold),
          ),
        ),
        body: TabBarView(
          controller: _tabController,
          children: [
            const _FeedTab(),
            _ReelsTab(approvedFuture: _approvedFuture),
            _ChaptersTab(
              galleryFuture: _galleryFuture,
              approvedFuture: _approvedFuture,
            ),
            const _MyUploadsTab(),
          ],
        ),
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 1. FEED TAB (Social Feed with Stories bar & reactions)
// -----------------------------------------------------------------------------

/// The feed, as the website builds it.
///
/// It reads `GET /uploads/feed`, which groups what one guest sent in one go
/// into one post. The tab used to draw the flat `/uploads/approved` list — one
/// card per file — so six photos sent together became six identical cards
/// here and a single collage on the site.
class _FeedTab extends StatefulWidget {
  const _FeedTab();

  @override
  State<_FeedTab> createState() => _FeedTabState();
}

class _FeedTabState extends State<_FeedTab> {
  List<FeedPost> _posts = const [];
  List<GuestUpload> _stories = const [];
  bool _loading = true;

  /// Null means the feed could not be fetched, which is not the same as a
  /// feed with nothing in it: one is our fault and the tab has to say so, the
  /// other is a wedding whose guests have not posted yet.
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    // The strip and the feed are asked for together, as the page asks for
    // them: a Story that has been approved should not wait on the posts.
    final results = await Future.wait([
      ApiService.instance.fetchFeed(limit: 24),
      ApiService.instance.fetchStories(),
      ContentSafety.instance.load(),
    ]);
    if (!mounted) return;
    final response = results[0] as FeedResponse?;
    setState(() {
      _loading = false;
      _failed = response == null;
      _posts = _withoutBlocked(response?.posts ?? const []);
      _stories = (results[1] as List<GuestUpload>)
          .where((story) => !ContentSafety.instance.isBlocked(story.guestName))
          .toList();
    });
  }

  /// Drops posts and comments from anyone this device has blocked.
  List<FeedPost> _withoutBlocked(List<FeedPost> posts) {
    final safety = ContentSafety.instance;
    return [
      for (final post in posts)
        if (!safety.isBlocked(post.displayName))
          post.copyWith(
            comments: post.comments
                .where((c) => !safety.isBlocked(c.displayName))
                .toList(),
          ),
    ];
  }

  /// Report or block, for a post ([comment] null) or one of its comments.
  Future<void> _moderate(FeedPost post, [FeedComment? comment]) async {
    final author = displayNameOrFallback(
      comment?.displayName ?? post.displayName,
    );
    final what = comment == null ? 'post' : 'comment';
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (sheet) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.flag_outlined),
              title: Text(trArgs('Report {0}', [what])),
              onTap: () => Navigator.pop(sheet, 'report'),
            ),
            ListTile(
              leading: const Icon(Icons.block),
              title: Text(trArgs('Block {0}', [author])),
              onTap: () => Navigator.pop(sheet, 'block'),
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
    if (!mounted || choice == null) return;
    if (choice == 'report') {
      await showReportFlow(
        context,
        postId: post.id,
        commentId: comment?.id,
        what: what,
      );
    } else if (await confirmBlock(context, author) && mounted) {
      setState(() {
        _posts = _withoutBlocked(_posts);
        _stories = _stories
            .where((s) => !ContentSafety.instance.isBlocked(s.guestName))
            .toList();
      });
    }
  }

  /// Applied here before the request goes out, and rolled back if it fails —
  /// the same optimistic update the website makes, so a tap feels immediate on
  /// a marquee's worth of signal.
  Future<void> _react(FeedPost post, String emoji) async {
    if (post.memories.isEmpty) return;
    final previous = post.myReaction;
    final next = previous == emoji ? null : emoji;
    final counts = Map<String, int>.from(post.reactionCounts);
    if (previous != null) {
      counts[previous] = ((counts[previous] ?? 0) - 1).clamp(0, 1 << 30);
      if (counts[previous] == 0) counts.remove(previous);
    }
    if (next != null) counts[next] = (counts[next] ?? 0) + 1;
    final total = counts.values.fold<int>(0, (sum, count) => sum + count);

    _replace(
      post.copyWith(
        myReaction: next,
        clearMyReaction: next == null,
        reactionCounts: counts,
        reactionCount: total,
      ),
    );

    final ok = await ApiService.instance.reactToPost(
      post.memories.first.id,
      emoji,
    );
    if (!ok && mounted) _replace(post);
  }

  void _replace(FeedPost post) {
    setState(() {
      _posts = [
        for (final existing in _posts) existing.id == post.id ? post : existing,
      ];
    });
  }

  Future<void> _comment(FeedPost post) async {
    final name = await _guestName();
    if (!mounted) return;
    final body = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: FeedTokens.card,
      builder: (sheetContext) => _CommentSheet(post: post, guestName: name),
    );
    if (body == null || body.trim().isEmpty) return;

    final comment = await ApiService.instance.commentOnPost(
      postId: post.id,
      guestName: name,
      body: body.trim(),
    );
    if (!mounted) return;
    if (comment == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(tr('Your comment could not be posted. Please try again.')),
        ),
      );
      return;
    }
    _replace(
      post.copyWith(
        comments: [...post.comments, comment],
        commentCount: post.commentCount + 1,
      ),
    );
  }

  /// The name this device has been posting under. The website reads the same
  /// thing from its `wedding_guest_name` cookie; here it is whatever the last
  /// upload from this phone was signed with.
  Future<String> _guestName() async {
    final mine = await MyUploads.all();
    for (final upload in mine) {
      if (upload.guestName.trim().isNotEmpty) return upload.guestName.trim();
    }
    return ApiService.instance.currentUser?.name ?? tr('A guest');
  }

  Future<void> _addStory(BuildContext context) async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const UploadMemoriesScreen()),
    );
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      color: FeedTokens.accent,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          if (_stories.isNotEmpty || !_loading) ...[
            _StoriesRow(stories: _stories, onAdd: () => _addStory(context)),
            const SizedBox(height: 16),
          ],
          if (_loading)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Center(
                child: CircularProgressIndicator(color: FeedTokens.accent),
              ),
            )
          else if (_failed)
            _FeedNotice(
              icon: Icons.cloud_off,
              title: tr('The feed could not be loaded'),
              body: tr('Check your connection and pull down to try again.'),
            )
          else if (_posts.isEmpty)
            _FeedNotice(
              icon: Icons.photo_library_outlined,
              title: tr('No guest memories yet'),
              body: tr('Be the first to share a moment from the wedding. 📸'),
            )
          else
            for (final post in _posts)
              FeedPostCard(
                post: post,
                onOpen: (index) {
                  final memory =
                      post.memories[index.clamp(0, post.memories.length - 1)];
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => MediaViewerScreen(
                        source: memory.fileUrl,
                        title: postCaptionOrNull(post.caption),
                        isVideo: memory.isVideo,
                      ),
                    ),
                  );
                },
                onReact: (emoji) => _react(post, emoji),
                onComment: () => _comment(post),
                onMore: () => _moderate(post),
                onCommentMore: (comment) => _moderate(post, comment),
              ),
        ],
      ),
    );
  }
}

/// What the feed says when it has nothing to show, or could not ask.
class _FeedNotice extends StatelessWidget {
  const _FeedNotice({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(top: 24),
      padding: const EdgeInsets.all(28),
      decoration: BoxDecoration(
        color: FeedTokens.card,
        borderRadius: BorderRadius.circular(FeedTokens.radiusMedium),
        boxShadow: FeedTokens.shadow,
      ),
      child: Column(
        children: [
          Icon(icon, size: 40, color: FeedTokens.accent),
          const SizedBox(height: 14),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: FeedTokens.display,
              fontSize: 22,
              fontWeight: FontWeight.w600,
              color: FeedTokens.txt,
            ),
          ),
          const SizedBox(height: 6),
          EmojiText(
            body,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: FeedTokens.body,
              fontSize: 14.5,
              height: 1.45,
              color: FeedTokens.txt2,
            ),
          ),
        ],
      ),
    );
  }
}

/// `.cbox` — the comment composer, with the thread above it.
class _CommentSheet extends StatefulWidget {
  const _CommentSheet({required this.post, required this.guestName});

  final FeedPost post;
  final String guestName;

  @override
  State<_CommentSheet> createState() => _CommentSheetState();
}

class _CommentSheetState extends State<_CommentSheet> {
  final TextEditingController _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 16,
        right: 16,
        top: 16,
        bottom: MediaQuery.viewInsetsOf(context).bottom + 16,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            widget.post.commentCount == 1
                ? tr('1 comment')
                : '${widget.post.commentCount} comments',
            style: TextStyle(
              fontFamily: FeedTokens.body,
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: FeedTokens.txt2,
            ),
          ),
          const SizedBox(height: 12),
          Flexible(
            child: ListView(
              shrinkWrap: true,
              children: [
                for (final comment in widget.post.comments)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        FeedAvatar(
                          name: displayNameOrFallback(comment.displayName),
                          colorSeed: comment.colorSeed,
                          size: 32,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                displayNameOrFallback(comment.displayName),
                                style: TextStyle(
                                  fontFamily: FeedTokens.body,
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w600,
                                  color: FeedTokens.txt,
                                ),
                              ),
                              Text(
                                comment.body,
                                style: TextStyle(
                                  fontFamily: FeedTokens.body,
                                  fontSize: 14,
                                  height: 1.4,
                                  color: FeedTokens.txt,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              FeedAvatar(name: widget.guestName, colorSeed: 0, size: 32),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _controller,
                  autofocus: true,
                  minLines: 1,
                  maxLines: 4,
                  decoration: InputDecoration(
                    hintText: trArgs('Comment as {0}…', [widget.guestName]),
                    filled: true,
                    fillColor: FeedTokens.hover,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(
                        FeedTokens.radiusLarge,
                      ),
                      borderSide: BorderSide.none,
                    ),
                  ),
                  onSubmitted: (value) => Navigator.pop(context, value),
                ),
              ),
              IconButton(
                icon: const Icon(Icons.send, color: FeedTokens.accent),
                onPressed: () => Navigator.pop(context, _controller.text),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// `.stories` — the Story strip above the feed.
///
/// Not a row of Instagram circles: the website's story is a 112×200 card with
/// a rimmed avatar in its corner and the guest's name over a gradient at the
/// bottom, and that is what this draws.
class _StoriesRow extends StatelessWidget {
  const _StoriesRow({required this.stories, required this.onAdd});

  final List<GuestUpload> stories;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 200,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 2),
        children: [
          _AddStoryCard(onTap: onAdd),
          for (final story in stories) ...[
            const SizedBox(width: 8),
            _StoryCard(story: story),
          ],
        ],
      ),
    );
  }
}

class _StoryCard extends StatelessWidget {
  const _StoryCard({required this.story});

  final GuestUpload story;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => MediaViewerScreen(
            source: story.fileUrl!,
            title: story.caption,
            isVideo: story.isVideo,
          ),
        ),
      ),
      child: Container(
        width: 112,
        height: 200,
        decoration: BoxDecoration(
          color: FeedTokens.card,
          borderRadius: BorderRadius.circular(10),
          boxShadow: FeedTokens.shadow,
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          fit: StackFit.expand,
          children: [
            MediaImage(source: story.fileUrl!, fit: BoxFit.cover),
            if (story.isVideo)
              const Center(
                child: Icon(
                  Icons.play_circle_fill,
                  size: 34,
                  color: FeedTokens.card,
                ),
              ),
            // `.story .rim`
            Positioned(
              top: 10,
              left: 10,
              child: Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: FeedTokens.accent, width: 3),
                  color: FeedTokens.card,
                ),
                child: Center(
                  child: Text(
                    displayNameOrFallback(
                      story.guestName,
                    ).trim().substring(0, 1).toUpperCase(),
                    style: TextStyle(
                      fontFamily: FeedTokens.body,
                      fontSize: 14.5,
                      fontWeight: FontWeight.w600,
                      color: FeedTokens.txt,
                    ),
                  ),
                ),
              ),
            ),
            // `.story .cap`
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: Container(
                padding: const EdgeInsets.fromLTRB(8, 22, 8, 9),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      FeedTokens.txt.withValues(alpha: 0),
                      FeedTokens.txt.withValues(alpha: 0.7),
                    ],
                  ),
                ),
                child: Text(
                  displayNameOrFallback(story.guestName),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: FeedTokens.body,
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    height: 1.25,
                    color: FeedTokens.card,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// `.story.add` — the first card in the strip.
class _AddStoryCard extends StatelessWidget {
  const _AddStoryCard({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 112,
        height: 200,
        decoration: BoxDecoration(
          color: FeedTokens.card,
          borderRadius: BorderRadius.circular(10),
          boxShadow: FeedTokens.shadow,
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          children: [
            Container(
              height: 145,
              width: double.infinity,
              color: FeedTokens.hover,
            ),
            Expanded(
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: Text(
                    tr('Add story'),
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: FeedTokens.body,
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: FeedTokens.txt,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 2. REELS TAB (Vertical Video Swiper)
// -----------------------------------------------------------------------------

class _ReelsTab extends StatelessWidget {
  const _ReelsTab({required this.approvedFuture});

  final Future<List<GuestUpload>> approvedFuture;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<GuestUpload>>(
      future: approvedFuture,
      builder: (context, snapshot) {
        final all = snapshot.data ?? const <GuestUpload>[];
        final videos = all
            .where((item) => item.isVideo && item.hasMedia)
            .toList();

        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }

        if (videos.isEmpty) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(
                    Icons.video_library,
                    size: 64,
                    color: WeddingColors.rose,
                  ),
                  const SizedBox(height: 16),
                  EmojiText(
                    tr('No Wedding Video Reels Yet 🎬'),
                    style: TextStyle(
                      fontFamily: FeedTokens.display,
                      fontSize: 22,
                      fontWeight: FontWeight.w600,
                      color: FeedTokens.txt,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    tr('Guest video uploads will appear here in TikTok/Reels full screen style.'),
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: FeedTokens.body,
                      fontSize: 14.5,
                      height: 1.45,
                      color: FeedTokens.txt2,
                    ),
                  ),
                ],
              ),
            ),
          );
        }

        return PageView.builder(
          scrollDirection: Axis.vertical,
          itemCount: videos.length,
          itemBuilder: (context, index) {
            return _ReelPlayerCard(upload: videos[index]);
          },
        );
      },
    );
  }
}

class _ReelPlayerCard extends StatefulWidget {
  const _ReelPlayerCard({required this.upload});

  final GuestUpload upload;

  @override
  State<_ReelPlayerCard> createState() => _ReelPlayerCardState();
}

class _ReelPlayerCardState extends State<_ReelPlayerCard> {
  VideoPlayerController? _controller;
  bool _initialized = false;
  bool _liked = false;

  @override
  void initState() {
    super.initState();
    if (widget.upload.hasMedia) {
      _controller =
          VideoPlayerController.networkUrl(Uri.parse(widget.upload.fileUrl!))
            ..initialize().then((_) {
              if (!mounted) return;
              setState(() => _initialized = true);
              _controller?.setLooping(true);
              _controller?.play();
            });
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        // Video
        if (_initialized && _controller != null)
          GestureDetector(
            onTap: () {
              setState(() {
                _controller!.value.isPlaying
                    ? _controller!.pause()
                    : _controller!.play();
              });
            },
            child: VideoPlayer(_controller!),
          )
        else
          const Center(
            child: CircularProgressIndicator(color: WeddingColors.rose),
          ),

        // Bottom Details Gradient
        Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          child: Container(
            padding: const EdgeInsets.fromLTRB(16, 40, 70, 24),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.bottomCenter,
                end: Alignment.topCenter,
                colors: [Colors.black87, Colors.transparent],
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    const CircleAvatar(
                      radius: 16,
                      backgroundColor: WeddingColors.rose,
                      child: Icon(
                        Icons.person,
                        size: 18,
                        color: WeddingColors.ink,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      widget.upload.guestName,
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  widget.upload.caption,
                  style: const TextStyle(color: Colors.white),
                ),
              ],
            ),
          ),
        ),

        // Right side action bar
        Positioned(
          right: 16,
          bottom: 40,
          child: Column(
            children: [
              IconButton(
                icon: Icon(
                  _liked ? Icons.favorite : Icons.favorite_border,
                  color: _liked ? Colors.red : Colors.white,
                  size: 32,
                ),
                onPressed: () => setState(() => _liked = !_liked),
              ),
              Text(
                tr('Like'),
                style: TextStyle(color: Colors.white, fontSize: 13.5),
              ),
              const SizedBox(height: 16),
              IconButton(
                icon: const Icon(Icons.share, color: Colors.white, size: 30),
                onPressed: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: EmojiText(tr('Reel link copied! ✅'))),
                  );
                },
              ),
              Text(
                tr('Share'),
                style: TextStyle(color: Colors.white, fontSize: 13.5),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

// -----------------------------------------------------------------------------
// 3. CHAPTERS TAB (Haldi, Mehendi, Sangeet, Wedding, Reception)
// -----------------------------------------------------------------------------

class _ChaptersTab extends StatefulWidget {
  const _ChaptersTab({
    required this.galleryFuture,
    required this.approvedFuture,
  });

  final Future<List<GalleryItem>> galleryFuture;
  final Future<List<GuestUpload>> approvedFuture;

  @override
  State<_ChaptersTab> createState() => _ChaptersTabState();
}

class _ChaptersTabState extends State<_ChaptersTab> {
  // English values: they filter by the words in each photo's own title and
  // caption, so only the chip label is translated.
  String _selectedCategory = 'All';
  final List<String> _categories = const [
    'All',
    'Haldi',
    'Sangeet',
    'Wedding',
    'Reception',
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // Category Pills
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              for (final cat in _categories)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(tr(cat)),
                    selected: _selectedCategory == cat,
                    selectedColor: WeddingColors.rose,
                    labelStyle: TextStyle(
                      color: _selectedCategory == cat
                          ? WeddingColors.ink
                          : Colors.white,
                      fontWeight: FontWeight.bold,
                    ),
                    onSelected: (val) {
                      if (val) setState(() => _selectedCategory = cat);
                    },
                  ),
                ),
            ],
          ),
        ),

        // Grid of filtered photos
        Expanded(
          child: FutureBuilder<List<GalleryItem>>(
            future: widget.galleryFuture,
            builder: (context, snapshot) {
              final items = snapshot.data ?? const <GalleryItem>[];
              final filtered = _selectedCategory == 'All'
                  ? items
                  : items
                        .where(
                          (i) =>
                              i.title.toLowerCase().contains(
                                _selectedCategory.toLowerCase(),
                              ) ||
                              i.caption.toLowerCase().contains(
                                _selectedCategory.toLowerCase(),
                              ),
                        )
                        .toList();

              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }

              if (filtered.isEmpty) {
                return Center(
                  child: Text(
                    trArgs('No photos for {0} chapter yet.', [tr(_selectedCategory)]),
                    style: TextStyle(
                      fontFamily: FeedTokens.body,
                      color: FeedTokens.txt2,
                    ),
                  ),
                );
              }

              return GridView.builder(
                padding: const EdgeInsets.all(12),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: 1.1,
                ),
                itemCount: filtered.length,
                itemBuilder: (context, index) {
                  final item = filtered[index];
                  return GestureDetector(
                    onTap: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => MediaViewerScreen(
                            source: item.imageAsset,
                            title: item.title,
                            isVideo: item.isVideo,
                          ),
                        ),
                      );
                    },
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: MediaImage(source: item.imageAsset),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }
}

// -----------------------------------------------------------------------------
// 4. MY UPLOADS TAB (Status tracking for guest uploaded items)
// -----------------------------------------------------------------------------

class _MyUploadsTab extends StatelessWidget {
  const _MyUploadsTab();

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<MyUpload>>(
      future: MyUploads.loadAll(),
      builder: (context, snapshot) {
        final uploads = snapshot.data ?? const <MyUpload>[];

        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }

        if (uploads.isEmpty) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(
                    Icons.cloud_upload_outlined,
                    size: 56,
                    color: WeddingColors.rose,
                  ),
                  const SizedBox(height: 16),
                  Text(
                    tr('No Uploads Tracked'),
                    style: TextStyle(
                      fontFamily: FeedTokens.display,
                      fontSize: 22,
                      fontWeight: FontWeight.w600,
                      color: FeedTokens.txt,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    tr('Your uploaded wedding photos and videos will appear here along with their moderation status.'),
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: FeedTokens.body,
                      fontSize: 14.5,
                      height: 1.45,
                      color: FeedTokens.txt2,
                    ),
                  ),
                ],
              ),
            ),
          );
        }

        return ListView.builder(
          padding: const EdgeInsets.all(16),
          itemCount: uploads.length,
          itemBuilder: (context, index) {
            final item = uploads[index];
            return Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: SectionCard(
                child: ListTile(
                  leading: CircleAvatar(
                    backgroundColor: WeddingColors.rose.withValues(alpha: 0.2),
                    child: Icon(
                      item.mediaType == 'Video' ? Icons.videocam : Icons.photo,
                    ),
                  ),
                  title: Text(item.caption),
                  subtitle: Text(trArgs('By {0} • {1}', [item.guestName, item.mediaType])),
                  trailing: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: WeddingColors.rose.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      tr('Pending Approval'),
                      style: TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }
}

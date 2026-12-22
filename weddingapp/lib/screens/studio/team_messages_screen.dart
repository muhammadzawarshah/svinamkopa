import 'dart:async';

import 'package:flutter/material.dart';

import '../../config/studio_session.dart';
import '../../models/team_chat_models.dart';
import '../../services/platform_api.dart';
import '../../services/team_chat_api.dart';
import '../../widgets/studio/studio_home_widgets.dart';
import '../../l10n/i18n.dart';

/// Chat screens stop polling offscreen and never paint a previous login's data.
abstract class _ChatState<T extends StatefulWidget> extends State<T>
    with WidgetsBindingObserver {
  late final String? accountId;
  late final String? _token;
  Timer? _timer;
  bool _resumed = true;
  bool get sessionActive =>
      accountId != null &&
      StudioSession.user?.id == accountId &&
      StudioSession.token == _token &&
      _token != null &&
      (StudioSession.user?.isOrganizer ?? false);
  bool get mayPoll =>
      mounted &&
      sessionActive &&
      _resumed &&
      (ModalRoute.of(context)?.isCurrent ?? true);
  Future<void> refreshChat();

  @override
  void initState() {
    super.initState();
    accountId = StudioSession.user?.id;
    _token = StudioSession.token;
    _resumed =
        WidgetsBinding.instance.lifecycleState == null ||
        WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed;
    WidgetsBinding.instance.addObserver(this);
    StudioSession.account.addListener(_sessionChanged);
  }

  void _sessionChanged() {
    if (!mounted) return;
    if (!sessionActive) {
      _timer?.cancel();
    }
    setState(() {});
  }

  void pollEvery(Duration interval) {
    _timer = Timer.periodic(interval, (_) {
      if (mayPoll) unawaited(refreshChat());
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _resumed = state == AppLifecycleState.resumed;
    if (_resumed && mayPoll) unawaited(refreshChat());
  }

  Widget sessionRequired() => _ChatNotice(
    icon: Icons.lock_outline_rounded,
    title: tr('Sign in to your team account'),
    message:
        tr('This chat session has ended. Return to your account and sign in again.'),
  );
  @override
  void dispose() {
    _timer?.cancel();
    StudioSession.account.removeListener(_sessionChanged);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }
}

class TeamMessagesScreen extends StatefulWidget {
  const TeamMessagesScreen({
    super.key,
    this.api,
    this.openTasks = false,
    this.embedded = false,
  });
  final TeamChatApi? api;
  final bool openTasks;
  final bool embedded;
  @override
  State<TeamMessagesScreen> createState() => _TeamMessagesScreenState();
}

class _TeamMessagesScreenState extends _ChatState<TeamMessagesScreen> {
  TeamChatApi get _api => widget.api ?? PlatformApi.instance;
  List<TeamChatContact> _contacts = [];
  final _search = TextEditingController();
  bool _loading = true, _fetching = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load(force: true));
    pollEvery(const Duration(seconds: 6));
  }

  @override
  Future<void> refreshChat() => _load();
  Future<void> _load({bool force = false}) async {
    if (_fetching || !sessionActive || (!force && !mayPoll)) return;
    _fetching = true;
    try {
      final contacts = await _api.chatContacts();
      if (!mounted || !sessionActive) return;
      setState(() {
        _contacts = contacts;
        _loading = false;
        _error = null;
      });
    } catch (error) {
      if (!mounted || !sessionActive) return;
      setState(() {
        if (error is StudioException && [403, 404].contains(error.statusCode)) {
          _contacts = [];
        }
        _loading = false;
        _error = _chatError(error);
      });
    } finally {
      _fetching = false;
    }
  }

  Future<void> _open(TeamChatContact contact) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => widget.openTasks && _api is TeamTaskApi
            ? TeamTasksScreen(peer: contact, api: _api as TeamTaskApi)
            : TeamConversationScreen(peer: contact, api: _api),
      ),
    );
    if (mounted && sessionActive) await _load(force: true);
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final query = _search.text.trim().toLowerCase();
    final filtered = _contacts
        .where(
          (person) =>
              '${person.displayName} ${person.email} ${person.roleLabel}'
                  .toLowerCase()
                  .contains(query),
        )
        .toList();
    final unread = _contacts.fold<int>(
      0,
      (total, contact) => total + contact.unreadCount,
    );
    return Theme(
      data: HomeTheme.themeData,
      child: Scaffold(
        backgroundColor: HomeColors.surface2,
        appBar: widget.embedded
            ? null
            : AppBar(
                backgroundColor: HomeColors.surface2,
                surfaceTintColor: Colors.transparent,
                title: Text(widget.openTasks ? tr('Team tasks') : tr('Team messages')),
                actions: [
                  IconButton(
                    tooltip: tr('Refresh conversations'),
                    onPressed: () => _load(force: true),
                    icon: const Icon(Icons.refresh_rounded),
                  ),
                ],
              ),
        body: !sessionActive
            ? sessionRequired()
            : SafeArea(
                top: false,
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 760),
                    child: Column(
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  const Icon(
                                    Icons.lock_outline_rounded,
                                    size: 14,
                                    color: HomeColors.rose,
                                  ),
                                  const SizedBox(width: 7),
                                  Expanded(
                                    child: Text(
                                      widget.openTasks
                                          ? tr('Choose a teammate to view their wedding tasks')
                                          : tr('Private conversations with your team'),
                                      style: HomeTheme.small,
                                    ),
                                  ),
                                  if (unread > 0) _UnreadBadge(unread),
                                ],
                              ),
                              const SizedBox(height: 18),
                              TextField(
                                key: const ValueKey('chat-search'),
                                controller: _search,
                                onChanged: (_) => setState(() {}),
                                decoration: InputDecoration(
                                  hintText: tr('Search name or role?'),
                                  prefixIcon: const Icon(Icons.search_rounded),
                                  filled: true,
                                  fillColor: HomeColors.paper,
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: const BorderSide(
                                      color: HomeColors.line,
                                    ),
                                  ),
                                  enabledBorder: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: const BorderSide(
                                      color: HomeColors.line,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (_error != null)
                          Padding(
                            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                            child: HomeError(
                              _error!,
                              onRetry: () => _load(force: true),
                            ),
                          ),
                        Expanded(
                          child: _loading
                              ? const Center(child: CircularProgressIndicator())
                              : RefreshIndicator(
                                  onRefresh: () => _load(force: true),
                                  child: ListView.builder(
                                    physics:
                                        const AlwaysScrollableScrollPhysics(),
                                    padding: const EdgeInsets.fromLTRB(
                                      16,
                                      0,
                                      16,
                                      24,
                                    ),
                                    itemCount: filtered.isEmpty
                                        ? 1
                                        : filtered.length,
                                    itemBuilder: (context, index) {
                                      if (filtered.isEmpty) {
                                        return _ChatNotice(
                                          icon: Icons.forum_outlined,
                                          title: query.isNotEmpty
                                              ? tr('No matching teammates')
                                              : tr('Your conversations start here'),
                                          message: query.isNotEmpty
                                              ? tr('Try another name or team role.')
                                              : (StudioSession.user?.role ==
                                                        'organizer_owner'
                                                    ? tr('Your accepted team members appear here. Choose someone to start planning together.')
                                                    : tr('Your organizer will appear here when their account is available.')),
                                        );
                                      }
                                      final contact = filtered[index],
                                          preview = contact.lastMessage;
                                      return Container(
                                        margin: const EdgeInsets.only(
                                          bottom: 9,
                                        ),
                                        decoration: BoxDecoration(
                                          color: contact.unreadCount > 0
                                              ? const Color(0xFFF0F4E8)
                                              : HomeColors.paper,
                                          border: Border.all(
                                            color: HomeColors.line,
                                          ),
                                          borderRadius: BorderRadius.circular(
                                            16,
                                          ),
                                        ),
                                        child: Material(
                                          type: MaterialType.transparency,
                                          child: ListTile(
                                            key: ValueKey(
                                              'chat-contact-${contact.id}',
                                            ),
                                            contentPadding:
                                                const EdgeInsets.symmetric(
                                                  horizontal: 14,
                                                  vertical: 9,
                                                ),
                                            leading: _ChatAvatar(contact),
                                            title: Text(
                                              contact.displayName,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 14,
                                                fontWeight: FontWeight.w600,
                                                color: HomeColors.ink,
                                              ),
                                            ),
                                            subtitle: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  contact.roleLabel,
                                                  style: HomeTheme.small
                                                      .copyWith(
                                                        color:
                                                            HomeColors.roseDeep,
                                                      ),
                                                ),
                                                const SizedBox(height: 5),
                                                Text(
                                                  preview == null
                                                      ? tr('Start a conversation')
                                                      : '${preview.senderId == accountId ? 'You: ' : ''}${preview.body}',
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: HomeTheme.small,
                                                ),
                                              ],
                                            ),
                                            trailing: Column(
                                              mainAxisAlignment:
                                                  MainAxisAlignment.center,
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.end,
                                              children: [
                                                if (preview != null)
                                                  Text(
                                                    _time(
                                                      context,
                                                      preview.createdAt,
                                                    ),
                                                    style: HomeTheme.small
                                                        .copyWith(fontSize: 12),
                                                  ),
                                                if (contact.unreadCount >
                                                    0) ...[
                                                  const SizedBox(height: 6),
                                                  _UnreadBadge(
                                                    contact.unreadCount,
                                                  ),
                                                ],
                                              ],
                                            ),
                                            onTap: () => _open(contact),
                                          ),
                                        ),
                                      );
                                    },
                                  ),
                                ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
      ),
    );
  }
}

class TeamConversationScreen extends StatefulWidget {
  const TeamConversationScreen({super.key, required this.peer, this.api});
  final TeamChatContact peer;
  final TeamChatApi? api;
  @override
  State<TeamConversationScreen> createState() => _TeamConversationScreenState();
}

class _TeamConversationScreenState extends _ChatState<TeamConversationScreen> {
  TeamChatApi get _api => widget.api ?? PlatformApi.instance;
  final _draft = TextEditingController();
  final _scroll = ScrollController();
  List<TeamChatMessage> _messages = [];
  bool _loading = true,
      _fetching = false,
      _sending = false,
      _olderBusy = false,
      _hasMore = false,
      _hasLoaded = false,
      _unavailable = false;
  String? _error, _refreshError, _lastReadId;
  ({String body, String id})? _retry;

  @override
  void initState() {
    super.initState();
    unawaited(_load(force: true));
    pollEvery(const Duration(seconds: 3));
  }

  @override
  Future<void> refreshChat() => _load();
  bool get _nearBottom => !_scroll.hasClients || _scroll.offset < 100;
  void _toLatest() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _scroll.hasClients) {
        _scroll.animateTo(
          0,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _load({bool force = false}) async {
    if (_fetching || !sessionActive || (!force && !mayPoll)) return;
    _fetching = true;
    try {
      final page = await _api.chatMessages(widget.peer.id);
      if (!mounted || !sessionActive) return;
      final follow = _nearBottom;
      setState(() {
        if (!_hasLoaded) _hasMore = page.hasMore;
        _hasLoaded = true;
        _messages = mergeTeamMessages(_messages, page.messages);
        _loading = false;
        _refreshError = null;
        _unavailable = false;
      });
      if (follow) _toLatest();
      final unread = page.messages
          .where(
            (message) =>
                message.recipientId == accountId && message.readAt == null,
          )
          .toList();
      if (unread.isNotEmpty && unread.last.id != _lastReadId && mayPoll) {
        await _api.readChatMessages(widget.peer.id, unread.last.id);
        if (mounted && sessionActive) _lastReadId = unread.last.id;
      }
    } catch (error) {
      if (!mounted || !sessionActive) return;
      setState(() {
        _loading = false;
        _refreshError = _chatError(error);
        if (error is StudioException && [403, 404].contains(error.statusCode)) {
          _unavailable = true;
          _messages = [];
        }
      });
    } finally {
      _fetching = false;
    }
  }

  Future<void> _older() async {
    if (_olderBusy || _messages.isEmpty || !sessionActive) return;
    setState(() => _olderBusy = true);
    try {
      final page = await _api.chatMessages(
        widget.peer.id,
        before: _messages.first.id,
      );
      if (!mounted || !sessionActive) return;
      setState(() {
        _messages = mergeTeamMessages(_messages, page.messages);
        _hasMore = page.hasMore;
        _error = null;
      });
    } catch (error) {
      if (mounted && sessionActive) setState(() => _error = _chatError(error));
    } finally {
      if (mounted) setState(() => _olderBusy = false);
    }
  }

  Future<void> _send() async {
    final body = _draft.text.trim();
    if (_sending || _unavailable || !sessionActive || body.isEmpty) return;
    if (body.length > 4000) {
      setState(() => _error = tr('Write a message of up to 4,000 characters.'));
      return;
    }
    final attempt = _retry?.body == body
        ? _retry!
        : (body: body, id: newTeamMessageId());
    _retry = attempt;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final message = await _api.sendChatMessage(
        widget.peer.id,
        body: body,
        clientMessageId: attempt.id,
      );
      if (!mounted || !sessionActive) return;
      setState(() {
        _messages = mergeTeamMessages(_messages, [message]);
        _draft.clear();
        _retry = null;
      });
      _toLatest();
    } catch (error) {
      if (mounted && sessionActive) setState(() => _error = _chatError(error));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  void dispose() {
    _draft.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Theme(
    data: HomeTheme.themeData,
    child: Scaffold(
      backgroundColor: HomeColors.surface2,
      appBar: AppBar(
        backgroundColor: HomeColors.paper,
        surfaceTintColor: Colors.transparent,
        titleSpacing: 0,
        title: !sessionActive
            ? Text(tr('Team messages'))
            : Row(
                children: [
                  SizedBox(
                    width: 36,
                    height: 36,
                    child: _ChatAvatar(widget.peer),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.peer.displayName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        Text(
                          widget.peer.roleLabel,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: HomeTheme.small,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
        actions: [
          if (sessionActive && _api is TeamTaskApi)
            Tooltip(
              message: tr('Tasks'),
              child: TextButton.icon(
                icon: const Icon(Icons.checklist_rounded, size: 19),
                label: Text(tr('Tasks')),
                onPressed: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => TeamTasksScreen(
                        peer: widget.peer,
                        api: _api as TeamTaskApi,
                      ),
                    ),
                  );
                  if (mounted && sessionActive) await _load(force: true);
                },
              ),
            ),
          const Padding(
            padding: EdgeInsets.all(18),
            child: Icon(
              Icons.lock_outline_rounded,
              size: 17,
              color: HomeColors.rose,
            ),
          ),
        ],
      ),
      body: !sessionActive
          ? sessionRequired()
          : SafeArea(
              top: false,
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 760),
                  child: Column(
                    children: [
                      if (_refreshError != null)
                        Container(
                          width: double.infinity,
                          color: const Color(0xFFFFF5DF),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 8,
                          ),
                          child: Text(
                            _unavailable
                                ? _refreshError!
                                : trArgs('{0} Retrying automatically.', [_refreshError]),
                            style: HomeTheme.small.copyWith(
                              color: HomeColors.amber,
                            ),
                          ),
                        ),
                      Expanded(
                        child: _loading
                            ? const Center(child: CircularProgressIndicator())
                            : _messages.isEmpty
                            ? _ChatNotice(
                                icon: Icons.chat_bubble_outline_rounded,
                                title: _unavailable
                                    ? tr('Conversation unavailable')
                                    : trArgs('Say hello to {0}', [widget.peer.displayName.split(' ').first]),
                                message: _unavailable
                                    ? tr('This person is no longer available for team messages.')
                                    : tr('Share a quick update or plan the next wedding detail.'),
                              )
                            : ListView.builder(
                                key: const ValueKey('chat-history'),
                                controller: _scroll,
                                reverse: true,
                                padding: const EdgeInsets.fromLTRB(
                                  16,
                                  16,
                                  16,
                                  12,
                                ),
                                itemCount:
                                    _messages.length + (_hasMore ? 1 : 0),
                                itemBuilder: (context, reverseIndex) {
                                  if (reverseIndex == _messages.length) {
                                    return Center(
                                      child: TextButton(
                                        key: const ValueKey('chat-older'),
                                        onPressed: _olderBusy ? null : _older,
                                        child: Text(
                                          _olderBusy
                                              ? tr('Loading?')
                                              : tr('Load earlier messages'),
                                        ),
                                      ),
                                    );
                                  }
                                  final index =
                                      _messages.length - 1 - reverseIndex;
                                  final message = _messages[index];
                                  final showDate =
                                      index == 0 ||
                                      !DateUtils.isSameDay(
                                        _messages[index - 1].createdAt
                                            .toLocal(),
                                        message.createdAt.toLocal(),
                                      );
                                  return Column(
                                    children: [
                                      if (showDate)
                                        Padding(
                                          padding: const EdgeInsets.symmetric(
                                            vertical: 16,
                                          ),
                                          child: DecoratedBox(
                                            decoration: BoxDecoration(
                                              color: const Color(0xFFEEF2E6),
                                              borderRadius:
                                                  BorderRadius.circular(20),
                                            ),
                                            child: Padding(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                    horizontal: 12,
                                                    vertical: 5,
                                                  ),
                                              child: Text(
                                                MaterialLocalizations.of(
                                                  context,
                                                ).formatMediumDate(
                                                  message.createdAt.toLocal(),
                                                ),
                                                style: HomeTheme.small.copyWith(
                                                  fontSize: 12,
                                                ),
                                              ),
                                            ),
                                          ),
                                        ),
                                      _MessageBubble(
                                        message: message,
                                        own: message.senderId == accountId,
                                      ),
                                    ],
                                  );
                                },
                              ),
                      ),
                      if (!_unavailable)
                        Container(
                          decoration: const BoxDecoration(
                            color: HomeColors.paper,
                            border: Border(
                              top: BorderSide(color: HomeColors.line),
                            ),
                          ),
                          padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
                          child: Column(
                            children: [
                              if (_error != null)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 8),
                                  child: Semantics(
                                    liveRegion: true,
                                    child: Text(
                                      _error!,
                                      style: HomeTheme.small.copyWith(
                                        color: HomeColors.red,
                                      ),
                                    ),
                                  ),
                                ),
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  Expanded(
                                    child: TextField(
                                      key: const ValueKey('chat-draft'),
                                      controller: _draft,
                                      enabled: !_sending,
                                      minLines: 1,
                                      maxLines: 5,
                                      maxLength: 4000,
                                      keyboardType: TextInputType.multiline,
                                      textCapitalization:
                                          TextCapitalization.sentences,
                                      textInputAction: TextInputAction.newline,
                                      onChanged: (_) => setState(() {}),
                                      buildCounter:
                                          (
                                            context, {
                                            required currentLength,
                                            required isFocused,
                                            maxLength,
                                          }) => null,
                                      decoration: InputDecoration(
                                        hintText: tr('Write a message?'),
                                        filled: true,
                                        fillColor: HomeColors.surface2,
                                        contentPadding:
                                            const EdgeInsets.symmetric(
                                              horizontal: 14,
                                              vertical: 12,
                                            ),
                                        border: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            14,
                                          ),
                                          borderSide: const BorderSide(
                                            color: HomeColors.line,
                                          ),
                                        ),
                                        enabledBorder: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            14,
                                          ),
                                          borderSide: const BorderSide(
                                            color: HomeColors.line,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  SizedBox(
                                    width: 48,
                                    height: 48,
                                    child: FilledButton(
                                      key: const ValueKey('chat-send'),
                                      onPressed:
                                          _sending || _draft.text.trim().isEmpty
                                          ? null
                                          : _send,
                                      style: FilledButton.styleFrom(
                                        padding: EdgeInsets.zero,
                                        backgroundColor: HomeColors.wine,
                                        shape: RoundedRectangleBorder(
                                          borderRadius: BorderRadius.circular(
                                            14,
                                          ),
                                        ),
                                      ),
                                      child: _sending
                                          ? const SizedBox(
                                              width: 18,
                                              height: 18,
                                              child: CircularProgressIndicator(
                                                strokeWidth: 2,
                                                color: Colors.white,
                                              ),
                                            )
                                          : Icon(
                                              Icons.send_rounded,
                                              size: 20,
                                              semanticLabel: tr('Send message'),
                                            ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Align(
                                alignment: Alignment.centerRight,
                                child: Text(
                                  '${_draft.text.length}/4,000',
                                  style: HomeTheme.small.copyWith(fontSize: 12),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
    ),
  );
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({required this.message, required this.own});
  final TeamChatMessage message;
  final bool own;
  @override
  Widget build(BuildContext context) => Align(
    alignment: own ? Alignment.centerRight : Alignment.centerLeft,
    child: ConstrainedBox(
      constraints: BoxConstraints(
        maxWidth: MediaQuery.sizeOf(context).width.clamp(0, 760) * .84,
      ),
      child: Container(
        key: ValueKey('chat-message-${message.id}'),
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.fromLTRB(13, 10, 13, 7),
        decoration: BoxDecoration(
          color: own ? const Color(0xFFEAF0DF) : HomeColors.paper,
          border: Border.all(
            color: own ? const Color(0xFFDBE5CE) : HomeColors.line,
          ),
          borderRadius: BorderRadius.only(
            topLeft: Radius.circular(own ? 16 : 3),
            topRight: Radius.circular(own ? 3 : 16),
            bottomLeft: const Radius.circular(16),
            bottomRight: const Radius.circular(16),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.end,
          mainAxisSize: MainAxisSize.min,
          children: [
            Align(
              alignment: Alignment.centerLeft,
              widthFactor: 1,
              child: SelectableText(
                message.body,
                style: HomeTheme.body.copyWith(fontSize: 14),
              ),
            ),
            const SizedBox(height: 5),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  _time(context, message.createdAt),
                  style: HomeTheme.small.copyWith(fontSize: 11),
                ),
                if (own) ...[
                  const SizedBox(width: 5),
                  Icon(
                    message.readAt == null
                        ? Icons.check_rounded
                        : Icons.done_all_rounded,
                    size: 14,
                    color: message.readAt == null
                        ? HomeColors.muted
                        : HomeColors.green,
                    semanticLabel: message.readAt == null ? tr('Sent') : tr('Read'),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    ),
  );
}

class _ChatAvatar extends StatelessWidget {
  const _ChatAvatar(this.contact);
  final TeamChatContact contact;
  @override
  Widget build(BuildContext context) => Container(
    width: 44,
    height: 44,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: const Color(0xFFEAF0DF),
      border: Border.all(color: const Color(0xFFDCE5D0)),
      borderRadius: BorderRadius.circular(13),
    ),
    child: Text(
      contact.initials,
      style: const TextStyle(
        color: HomeColors.wine,
        fontSize: 13.5,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _UnreadBadge extends StatelessWidget {
  const _UnreadBadge(this.count);
  final int count;
  @override
  Widget build(BuildContext context) => Semantics(
    label: trArgs('{0} unread messages', [count]),
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: HomeColors.wine,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        count > 99 ? '99+' : '$count',
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.w700,
        ),
      ),
    ),
  );
}

class _ChatNotice extends StatelessWidget {
  const _ChatNotice({
    required this.icon,
    required this.title,
    required this.message,
  });
  final IconData icon;
  final String title, message;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 45),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 42, color: HomeColors.roseSoft),
          const SizedBox(height: 16),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: HomeTheme.display,
              color: HomeColors.ink,
              fontSize: 24,
            ),
          ),
          const SizedBox(height: 9),
          Text(message, textAlign: TextAlign.center, style: HomeTheme.body),
        ],
      ),
    ),
  );
}

String _time(BuildContext context, DateTime date) =>
    MaterialLocalizations.of(context).formatTimeOfDay(
      TimeOfDay.fromDateTime(date.toLocal()),
      alwaysUse24HourFormat: MediaQuery.alwaysUse24HourFormatOf(context),
    );
String _chatError(Object error) => error is StudioException
    ? error.message
    : tr('Could not reach your team messages. Please try again.');

class TeamTasksScreen extends StatefulWidget {
  const TeamTasksScreen({super.key, required this.peer, required this.api});
  final TeamChatContact peer;
  final TeamTaskApi api;
  @override
  State<TeamTasksScreen> createState() => _TeamTasksScreenState();
}

class _TeamTasksScreenState extends _ChatState<TeamTasksScreen> {
  final _draft = TextEditingController();
  List<TeamTask> _tasks = [];
  List<TaskWedding>? _weddings;
  String? _tenantId;
  DateTime? _deadline;
  bool _loading = true, _fetching = false, _busy = false;
  int _version = 0;
  String? _error;
  ({String title, String id, String tenantId, String dueAt})? _retry;
  bool get _owner => StudioSession.user?.role == 'organizer_owner';
  @override
  void initState() {
    super.initState();
    unawaited(_load(force: true));
    pollEvery(const Duration(seconds: 3));
  }

  @override
  Future<void> refreshChat() => _load();
  Future<void> _load({bool force = false}) async {
    if (_fetching || !sessionActive || (!force && !mayPoll)) return;
    _fetching = true;
    final version = _version;
    try {
      final rows = await widget.api.chatTasks(widget.peer.id);
      final weddings = _owner
          ? (_weddings ?? await widget.api.taskWeddings())
          : <TaskWedding>[];
      if (!mounted || !sessionActive || version != _version) return;
      setState(() {
        _tasks = rows;
        _weddings = weddings;
        _loading = false;
      });
    } catch (error) {
      if (mounted && sessionActive) {
        setState(() {
          _error = _chatError(error);
          _loading = false;
          if (error is StudioException &&
              [403, 404].contains(error.statusCode)) {
            _tasks = [];
          }
        });
      }
    } finally {
      _fetching = false;
    }
  }

  String _deadlineText(DateTime date) {
    final local = date.toLocal();
    String pad(int n) => n.toString().padLeft(2, '0');
    return '${local.year}-${pad(local.month)}-${pad(local.day)} ${pad(local.hour)}:${pad(local.minute)} (${local.timeZoneName})';
  }

  Future<void> _pickDeadline() async {
    final now = DateTime.now();
    final initial = _deadline != null && _deadline!.isAfter(now)
        ? _deadline!
        : now.add(const Duration(days: 1));
    final date = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 10),
      locale: const Locale('en'),
    );
    if (date == null || !mounted || !sessionActive) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(initial),
    );
    if (time == null || !mounted || !sessionActive) return;
    final deadline = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    setState(() {
      if (!deadline.isAfter(DateTime.now())) {
        _error = tr('Choose a deadline in the future.');
      } else {
        _deadline = deadline;
        _error = null;
      }
    });
  }

  Future<void> _create() async {
    final title = _draft.text.trim();
    if (_busy ||
        title.isEmpty ||
        _tenantId == null ||
        _deadline == null ||
        !sessionActive) {
      return;
    }
    final dueAt = _deadline!.toUtc().toIso8601String();
    if (_retry?.dueAt != dueAt && !_deadline!.isAfter(DateTime.now())) {
      setState(() => _error = tr('Choose a deadline in the future.'));
      return;
    }
    final attempt =
        _retry?.title == title &&
            _retry?.tenantId == _tenantId &&
            _retry?.dueAt == dueAt
        ? _retry!
        : (
            title: title,
            id: newTeamMessageId(),
            tenantId: _tenantId!,
            dueAt: dueAt,
          );
    _retry = attempt;
    _version++;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final task = await widget.api.createChatTask(
        widget.peer.id,
        title: title,
        clientTaskId: attempt.id,
        tenantId: attempt.tenantId,
        dueAt: attempt.dueAt,
      );
      if (!mounted || !sessionActive) return;
      _version++;
      setState(() {
        _tasks = [task, ..._tasks.where((row) => row.id != task.id)];
        _draft.clear();
        _deadline = null;
        _retry = null;
      });
    } catch (error) {
      if (mounted && sessionActive) setState(() => _error = _chatError(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _complete(TeamTask task) async {
    if (_busy ||
        _owner ||
        task.assigneeId != accountId ||
        task.completedAt != null ||
        !sessionActive) {
      return;
    }
    _version++;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final updated = await widget.api.completeChatTask(
        widget.peer.id,
        task.id,
      );
      if (!mounted || !sessionActive) return;
      _version++;
      setState(
        () => _tasks = _tasks
            .map((row) => row.id == updated.id ? updated : row)
            .toList(),
      );
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(tr('Task marked done. Your organizer has been notified.')),
        ),
      );
    } catch (error) {
      if (mounted && sessionActive) setState(() => _error = _chatError(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Theme(
    data: HomeTheme.themeData,
    child: Scaffold(
      backgroundColor: HomeColors.surface2,
      appBar: AppBar(
        title: Text(tr('Tasks')),
        actions: [
          IconButton(
            tooltip: tr('Refresh tasks'),
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => _load(force: true),
          ),
        ],
      ),
      body: !sessionActive
          ? sessionRequired()
          : SafeArea(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 760),
                  child: ListView(
                    padding: const EdgeInsets.only(bottom: 24),
                    children: [
                      Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              widget.peer.displayName,
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              '${_tasks.where((task) => task.completedAt != null).length}/${_tasks.length} completed',
                              style: HomeTheme.body,
                            ),
                            const SizedBox(height: 8),
                            Text(
                              _owner
                                  ? tr('Assign tasks to this member. Only they can tick them when finished.')
                                  : tr('Mark a task Done when finished. Your organizer gets an update.'),
                              style: HomeTheme.small,
                            ),
                            const SizedBox(height: 4),
                            Text(
                              tr('Tasks stay on record and cannot be deleted.'),
                              style: HomeTheme.small,
                            ),
                            if (_owner) ...[
                              const SizedBox(height: 16),
                              DropdownButtonFormField<String>(
                                initialValue: _tenantId,
                                isExpanded: true,
                                decoration: InputDecoration(
                                  labelText: tr('Wedding (required)'),
                                ),
                                hint: Text(
                                  _weddings == null
                                      ? tr('Loading weddings...')
                                      : tr('Select a wedding'),
                                ),
                                items: (_weddings ?? <TaskWedding>[])
                                    .map(
                                      (wedding) => DropdownMenuItem(
                                        value: wedding.id,
                                        child: Text(
                                          wedding.name,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                    )
                                    .toList(),
                                onChanged:
                                    _busy ||
                                        _weddings == null ||
                                        _weddings!.isEmpty
                                    ? null
                                    : (value) =>
                                          setState(() => _tenantId = value),
                              ),
                              if (_weddings != null && _weddings!.isEmpty)
                                Padding(
                                  padding: EdgeInsets.only(top: 10),
                                  child: Text(
                                    tr('Create a wedding before assigning tasks.'),
                                    style: HomeTheme.small,
                                  ),
                                ),
                              const SizedBox(height: 12),
                              TextField(
                                controller: _draft,
                                enabled: !_busy,
                                maxLength: 500,
                                minLines: 1,
                                maxLines: 3,
                                decoration: InputDecoration(
                                  labelText: tr('New task'),
                                  hintText: tr('What needs to be done?'),
                                ),
                              ),
                              OutlinedButton.icon(
                                onPressed: _busy ? null : _pickDeadline,
                                icon: const Icon(Icons.event_rounded),
                                label: Text(
                                  _deadline == null
                                      ? tr('Choose deadline')
                                      : trArgs('Deadline: {0}', [_deadlineText(_deadline!)]),
                                ),
                              ),
                              Text(
                                tr('Choose a date and time in your local time zone.'),
                                style: HomeTheme.small,
                              ),
                              const SizedBox(height: 8),
                              FilledButton(
                                onPressed:
                                    _busy ||
                                        _tenantId == null ||
                                        _deadline == null
                                    ? null
                                    : _create,
                                child: Text(tr('Assign task')),
                              ),
                            ],
                            if (_error != null)
                              Text(
                                _error!,
                                style: const TextStyle(color: Colors.red),
                              ),
                          ],
                        ),
                      ),
                      if (_loading)
                        const Center(child: CircularProgressIndicator())
                      else if (_tasks.isEmpty)
                        Center(child: Text(tr('No tasks assigned yet.')))
                      else
                        ..._tasks.map(
                          (task) => Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Card(
                              child: CheckboxListTile(
                                value: task.completedAt != null,
                                onChanged:
                                    _owner ||
                                        _busy ||
                                        task.assigneeId != accountId ||
                                        task.completedAt != null
                                    ? null
                                    : (_) => _complete(task),
                                secondary: task.completedAt != null || _owner
                                    ? Chip(
                                        avatar: Icon(
                                          task.completedAt != null
                                              ? Icons.check_circle_rounded
                                              : Icons.schedule_rounded,
                                          size: 16,
                                          color: task.completedAt != null
                                              ? HomeColors.green
                                              : HomeColors.rose,
                                        ),
                                        label: Text(
                                          task.completedAt != null
                                              ? tr('Done')
                                              : tr('Pending'),
                                        ),
                                      )
                                    : FilledButton.tonalIcon(
                                        onPressed:
                                            _busy ||
                                                task.assigneeId != accountId
                                            ? null
                                            : () => _complete(task),
                                        icon: const Icon(
                                          Icons.check_rounded,
                                          size: 16,
                                        ),
                                        label: Text(tr('Done')),
                                      ),
                                controlAffinity:
                                    ListTileControlAffinity.leading,
                                title: Text(
                                  task.title,
                                  style: TextStyle(
                                    decoration: task.completedAt != null
                                        ? TextDecoration.lineThrough
                                        : null,
                                  ),
                                ),
                                subtitle: Text(
                                  '${task.weddingName ?? 'Earlier task - wedding not specified'}${task.dueAt == null ? '' : '\nDeadline: ${_deadlineText(task.dueAt!)}${task.completedAt == null && !task.dueAt!.isAfter(DateTime.now()) ? ' - Overdue' : ''}'}\n${task.completedAt == null ? 'To do' : 'Completed ${MaterialLocalizations.of(context).formatMediumDate(task.completedAt!.toLocal())}'}',
                                ),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
    ),
  );
}

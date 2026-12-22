import 'package:flutter/material.dart';

import '../../services/platform_api.dart';
import '../../services/push_service.dart';
import '../../widgets/studio/studio_home_widgets.dart';
import '../../l10n/i18n.dart';

/// The customer's inbox: storage warnings, package reminders and
/// announcements from the Wedding Studio team.
///
/// Everything that was pushed to the phone is here too, so nothing is lost by
/// swiping a notification away — or by never allowing push at all.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<AppNotification> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final inbox = await PlatformApi.instance.notifications();
      if (!mounted) return;
      setState(() {
        _items = inbox.items;
        _loading = false;
        _error = null;
      });
      PushService.instance.unread.value = inbox.unread;
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = error is StudioException
            ? error.message
            : tr('Your notifications could not be loaded.');
      });
    }
  }

  Future<void> _open(AppNotification item) async {
    if (!item.read) {
      await PlatformApi.instance
          .markNotificationRead(item.id)
          .catchError((_) {});
      await _load();
    }
  }

  Future<void> _readAll() async {
    await PlatformApi.instance.markAllNotificationsRead().catchError((_) {});
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final hasUnread = _items.any((item) => !item.read);
    return Theme(
      data: HomeTheme.themeData,
      child: Scaffold(
        backgroundColor: HomeColors.surface2,
        appBar: AppBar(
          backgroundColor: HomeColors.surface2,
          surfaceTintColor: Colors.transparent,
          foregroundColor: HomeColors.ink,
          elevation: 0,
          title: Text(tr('Notifications')),
          actions: [
            if (hasUnread)
              TextButton(
                onPressed: _readAll,
                style: TextButton.styleFrom(foregroundColor: HomeColors.rose),
                child: Text(tr('Mark all read')),
              ),
            const SizedBox(width: 6),
          ],
        ),
        body: _loading
            ? const Center(
                child: CircularProgressIndicator(
                  color: HomeColors.rose,
                  strokeWidth: 2,
                ),
              )
            : RefreshIndicator(
                color: HomeColors.rose,
                onRefresh: _load,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 36),
                  children: [
                    if (_error != null) HomeError(_error!, onRetry: _load),
                    if (_error == null && _items.isEmpty)
                      Padding(
                        padding: EdgeInsets.only(top: 80),
                        child: Column(
                          children: [
                            Icon(
                              Icons.notifications_none_rounded,
                              size: 46,
                              color: HomeColors.roseSoft,
                            ),
                            SizedBox(height: 12),
                            Text(
                              tr('No notifications yet'),
                              style: TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w600,
                                color: HomeColors.ink,
                              ),
                            ),
                            SizedBox(height: 6),
                            Text(
                              tr('Task completions, wedding updates and package reminders will appear here.'),
                              textAlign: TextAlign.center,
                              style: HomeTheme.small,
                            ),
                          ],
                        ),
                      ),
                    ..._items.map(_tile),
                  ],
                ),
              ),
      ),
    );
  }

  Widget _tile(AppNotification item) {
    final (icon, color) = switch (item.type) {
      'task_completed' => (Icons.task_alt_rounded, HomeColors.green),
      'task_assigned' => (Icons.assignment_rounded, HomeColors.rose),
      'task_overdue' => (Icons.schedule_rounded, HomeColors.rose),
      'storage' => (Icons.cloud_outlined, HomeColors.amber),
      'expiry' => (Icons.event_busy_outlined, HomeColors.red),
      'billing' => (Icons.receipt_long_outlined, HomeColors.green),
      _ => (Icons.campaign_outlined, HomeColors.rose),
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: item.read ? HomeColors.paper : HomeColors.blush,
        borderRadius: BorderRadius.circular(HomeTheme.radiusSmall),
        child: InkWell(
          borderRadius: BorderRadius.circular(HomeTheme.radiusSmall),
          onTap: () => _open(item),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(HomeTheme.radiusSmall),
              border: Border.all(color: HomeColors.line),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                CircleAvatar(
                  radius: 19,
                  backgroundColor: color.withValues(alpha: 0.12),
                  child: Icon(icon, color: color, size: 20),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              item.title,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: item.read
                                    ? FontWeight.w500
                                    : FontWeight.w700,
                                color: HomeColors.ink,
                              ),
                            ),
                          ),
                          if (!item.read)
                            Container(
                              width: 8,
                              height: 8,
                              decoration: const BoxDecoration(
                                color: HomeColors.rose,
                                shape: BoxShape.circle,
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(item.body, style: HomeTheme.small),
                      const SizedBox(height: 6),
                      Text(
                        _when(item.createdAt),
                        style: const TextStyle(
                          fontSize: 13,
                          color: HomeColors.muted,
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
    );
  }

  String _when(DateTime at) {
    final diff = DateTime.now().difference(at);
    if (diff.inMinutes < 1) return tr('Just now');
    if (diff.inHours < 1) return trArgs('{0} min ago', [diff.inMinutes]);
    if (diff.inDays < 1) return trArgs('{0} h ago', [diff.inHours]);
    if (diff.inDays < 7) return trArgs('{0} d ago', [diff.inDays]);
    return '${at.day}/${at.month}/${at.year}';
  }
}

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_service.dart';
import '../l10n/i18n.dart';

/// Reporting and blocking for guest content (App Store guideline 1.2).
///
/// A report goes to the couple's admin inbox, where they can remove the post.
/// Blocking is per device: guests have no accounts, so the app hides
/// everything from that display name on this phone.
class ContentSafety {
  ContentSafety._();
  static final ContentSafety instance = ContentSafety._();

  static const _blockedKey = 'blocked_guest_names';

  /// Lower-cased display names this device has blocked.
  Set<String> _blocked = {};

  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      _blocked = (prefs.getStringList(_blockedKey) ?? const []).toSet();
    } catch (_) {
      _blocked = {};
    }
  }

  bool isBlocked(String displayName) =>
      _blocked.contains(displayName.trim().toLowerCase());

  Future<void> block(String displayName) async {
    _blocked.add(displayName.trim().toLowerCase());
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_blockedKey, _blocked.toList());
    } catch (_) {
      // Still blocked for this session even if it could not be saved.
    }
  }
}

// A getter, not a field, so the text follows a language switch.
List<String> get _reasons => [
  tr('Inappropriate or offensive'),
  tr('Harassment or bullying'),
  tr('Spam'),
  tr('Shows me without my permission'),
  tr('Something else'),
];

/// Asks why, sends the report and says what happens next.
Future<void> showReportFlow(
  BuildContext context, {
  required String postId,
  String? commentId,
  required String what,
}) async {
  final messenger = ScaffoldMessenger.of(context);
  final reason = await showModalBottomSheet<String>(
    context: context,
    showDragHandle: true,
    builder: (sheet) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 0, 24, 8),
            child: Text(
              trArgs('Why are you reporting this {0}?', [what]),
              style: Theme.of(sheet).textTheme.titleMedium,
            ),
          ),
          for (final reason in _reasons)
            ListTile(
              title: Text(reason),
              onTap: () => Navigator.pop(sheet, reason),
            ),
          const SizedBox(height: 8),
        ],
      ),
    ),
  );
  if (reason == null) return;
  final ok = await ApiService.instance.reportPost(
    postId: postId,
    commentId: commentId,
    reason: reason,
    reporterName: ApiService.instance.currentUser?.name,
  );
  messenger.showSnackBar(
    SnackBar(
      content: Text(
        ok
            ? trArgs('Thanks for reporting. The couple will review this {0}.', [what])
            : tr('The report could not be sent. Please try again.'),
      ),
    ),
  );
}

/// Confirms, then blocks [displayName] on this device.
Future<bool> confirmBlock(BuildContext context, String displayName) async {
  final yes = await showDialog<bool>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: Text(trArgs('Block {0}?', [displayName])),
      content: Text(
        tr('You will no longer see their posts, stories or comments on this phone. '
        'To have something removed for everyone, report it as well.'),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialog, false),
          child: Text(tr('Cancel')),
        ),
        TextButton(
          onPressed: () => Navigator.pop(dialog, true),
          child: Text(tr('Block')),
        ),
      ],
    ),
  );
  if (yes != true) return false;
  await ContentSafety.instance.block(displayName);
  return true;
}

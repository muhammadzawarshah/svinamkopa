import 'dart:math';
import '../l10n/i18n.dart';

const teamChatRoleLabels = <String, String>{
  'wedding_planner': 'Wedding planner',
  'wedding_decorator': 'Wedding decorator',
  'bridal_assistance': 'Bridal assistance',
  'ceremony_coordinator': 'Ceremony coordinator',
  'wedding_photographer': 'Wedding photographer',
  'other': 'Other',
};

class TeamChatMessage {
  const TeamChatMessage({
    required this.id,
    required this.senderId,
    required this.recipientId,
    required this.body,
    required this.createdAt,
    this.readAt,
  });
  final String id, senderId, recipientId, body;
  final DateTime createdAt;
  final DateTime? readAt;
  factory TeamChatMessage.fromJson(Map<String, dynamic> json) =>
      TeamChatMessage(
        id: json['id'] as String,
        senderId: json['senderId'] as String,
        recipientId: json['recipientId'] as String,
        body: json['body'] as String,
        createdAt: DateTime.parse(json['createdAt'] as String),
        readAt: json['readAt'] == null
            ? null
            : DateTime.parse(json['readAt'] as String),
      );
}

class TeamChatPreview {
  const TeamChatPreview({
    required this.body,
    required this.senderId,
    required this.createdAt,
  });
  final String body, senderId;
  final DateTime createdAt;
  factory TeamChatPreview.fromJson(Map<String, dynamic> json) =>
      TeamChatPreview(
        body: json['body'] as String,
        senderId: json['senderId'] as String,
        createdAt: DateTime.parse(json['createdAt'] as String),
      );
}

class TeamChatContact {
  const TeamChatContact({
    required this.id,
    required this.fullName,
    required this.email,
    required this.role,
    this.jobRole = 'other',
    this.unreadCount = 0,
    this.lastMessage,
  });
  final String id, fullName, email, role, jobRole;
  final int unreadCount;
  final TeamChatPreview? lastMessage;
  String get displayName => fullName.trim().isEmpty ? email : fullName;
  String get roleLabel => role == 'organizer_owner'
      ? tr('Organizer')
      : tr(teamChatRoleLabels[jobRole] ?? 'Other');
  String get initials => displayName
      .trim()
      .split(RegExp(r'\s+'))
      .where((word) => word.isNotEmpty)
      .take(2)
      .map((word) => String.fromCharCode(word.runes.first))
      .join()
      .toUpperCase();
  factory TeamChatContact.fromJson(Map<String, dynamic> json) =>
      TeamChatContact(
        id: json['id'] as String,
        fullName: (json['fullName'] ?? '').toString(),
        email: (json['email'] ?? '').toString(),
        role: json['role'] as String,
        jobRole: (json['jobRole'] ?? 'other').toString(),
        unreadCount: (json['unreadCount'] as num?)?.toInt() ?? 0,
        lastMessage: json['lastMessage'] == null
            ? null
            : TeamChatPreview.fromJson(
                json['lastMessage'] as Map<String, dynamic>,
              ),
      );
}

class TeamChatPage {
  const TeamChatPage({required this.messages, required this.hasMore});
  final List<TeamChatMessage> messages;
  final bool hasMore;
  factory TeamChatPage.fromJson(Map<String, dynamic> json) => TeamChatPage(
    messages: (json['messages'] as List<dynamic>)
        .map((row) => TeamChatMessage.fromJson(row as Map<String, dynamic>))
        .toList(),
    hasMore: json['hasMore'] == true,
  );
}

List<TeamChatMessage> mergeTeamMessages(
  List<TeamChatMessage> previous,
  List<TeamChatMessage> incoming,
) {
  final byId = {for (final message in previous) message.id: message};
  for (final message in incoming) {
    byId[message.id] = message;
  }
  return byId.values.toList()..sort((a, b) {
    final time = a.createdAt.compareTo(b.createdAt);
    return time == 0 ? a.id.compareTo(b.id) : time;
  });
}

/// A stable UUID per send attempt makes retries safe across web and app.
String newTeamMessageId() {
  final random = Random.secure();
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  final hex = bytes
      .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
      .join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}

class TeamTask {
  const TeamTask({
    required this.id,
    required this.title,
    required this.assigneeId,
    this.tenantId,
    this.weddingName,
    this.dueAt,
    this.completedAt,
  });
  final String id, title, assigneeId;
  final String? tenantId, weddingName;
  final DateTime? dueAt, completedAt;
  factory TeamTask.fromJson(Map<String, dynamic> json) => TeamTask(
    id: json['id'] as String,
    title: json['title'] as String,
    assigneeId: json['assigneeId'] as String,
    tenantId: json['tenantId'] as String?,
    weddingName: json['weddingName'] as String?,
    dueAt: json['dueAt'] == null
        ? null
        : DateTime.parse(json['dueAt'] as String),
    completedAt: json['completedAt'] == null
        ? null
        : DateTime.parse(json['completedAt'] as String),
  );
}

class TaskWedding {
  const TaskWedding({required this.id, required this.name});
  final String id, name;
  factory TaskWedding.fromJson(Map<String, dynamic> json) =>
      TaskWedding(id: json['id'] as String, name: json['name'] as String);
}

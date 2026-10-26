import '../models/team_chat_models.dart';

/// Uses the same authenticated conversations and message IDs as the website.
abstract interface class TeamChatApi {
  Future<List<TeamChatContact>> chatContacts();
  Future<TeamChatPage> chatMessages(String peerId, {String? before});
  Future<TeamChatMessage> sendChatMessage(
    String peerId, {
    required String body,
    required String clientMessageId,
  });
  Future<void> readChatMessages(String peerId, String throughId);
}

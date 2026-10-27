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

abstract interface class TeamTaskApi {
  Future<List<TaskWedding>> taskWeddings();
  Future<List<TeamTask>> chatTasks(String peerId);
  Future<TeamTask> createChatTask(
    String peerId, {
    required String title,
    required String clientTaskId,
    required String tenantId,
    required String dueAt,
  });
  Future<TeamTask> completeChatTask(String peerId, String taskId);
}

import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/models/team_chat_models.dart';
import 'package:weddingapp/screens/studio/team_messages_screen.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/services/team_chat_api.dart';
import 'team_messages_screen_test.dart' show owner, planner, FakeChatApi, open;

class TaskFake extends FakeChatApi implements TeamTaskApi {
  @override
  Future<List<TaskWedding>> taskWeddings() async => [
    const TaskWedding(id: 'wedding-one', name: 'Ayesha & Hamza'),
  ];
  List<TeamTask> tasks = [];
  final ids = <String>[];
  int completed = 0;
  bool failCreate = false, failComplete = false;
  VoidCallback? onCompleted;
  @override
  Future<List<TeamTask>> chatTasks(String peerId) async => [...tasks];
  @override
  Future<TeamTask> createChatTask(
    String peerId, {
    required String title,
    required String clientTaskId,
    required String tenantId,
    required String dueAt,
  }) async {
    ids.add(clientTaskId);
    if (failCreate) {
      failCreate = false;
      throw StudioException('Try again');
    }
    final task = TeamTask(
      id: clientTaskId,
      title: title,
      assigneeId: peerId,
      tenantId: tenantId,
      weddingName: 'Ayesha & Hamza',
      dueAt: DateTime.parse(dueAt),
    );
    tasks = [task, ...tasks];
    return task;
  }

  @override
  Future<TeamTask> completeChatTask(String peerId, String taskId) async {
    completed++;
    if (failComplete) {
      failComplete = false;
      throw StudioException('Could not complete task. Try again.');
    }
    final task = tasks.firstWhere((row) => row.id == taskId);
    final done = TeamTask(
      id: task.id,
      title: task.title,
      assigneeId: task.assigneeId,
      tenantId: task.tenantId,
      weddingName: task.weddingName,
      dueAt: task.dueAt,
      completedAt: DateTime.utc(2026, 10, 26),
    );
    tasks = tasks.map((row) => row.id == taskId ? done : row).toList();
    onCompleted?.call();
    return done;
  }
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await StudioSession.save('token', owner);
  });
  tearDown(StudioSession.clear);
  testWidgets(
    'organizer opens tasks inside chat and retries assignments without changing reference',
    (tester) async {
      final api = TaskFake()..failCreate = true;
      await open(tester, TeamConversationScreen(peer: planner, api: api));
      await tester.tap(find.byTooltip('Tasks'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Confirm the florist');
      expect(
        tester
            .widget<FilledButton>(
              find.widgetWithText(FilledButton, 'Assign task'),
            )
            .onPressed,
        isNull,
      );
      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Ayesha & Hamza').last);
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Confirm the florist');
      expect(
        tester
            .widget<FilledButton>(
              find.widgetWithText(FilledButton, 'Assign task'),
            )
            .onPressed,
        isNull,
      );
      await tester.tap(find.text('Choose deadline'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Assign task'));
      await tester.tap(find.text('Assign task'));
      await tester.pumpAndSettle();
      expect(find.text('Try again'), findsOneWidget);
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        'Confirm the florist',
      );
      await tester.tap(find.text('Assign task'));
      await tester.pumpAndSettle();
      expect(api.ids.length, 2);
      expect(api.ids[0], api.ids[1]);
      expect(api.tasks.length, 1);
      expect(
        tester
            .widget<CheckboxListTile>(find.byType(CheckboxListTile))
            .onChanged,
        isNull,
      );
      expect(find.byIcon(Icons.delete), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'member can tick assigned task once and organizer sees completion on refresh',
    (tester) async {
      await StudioSession.save(
        'staff-token',
        const StudioUser(
          id: 'planner',
          email: 'maya@example.invalid',
          fullName: 'Maya',
          role: 'organizer_staff',
        ),
      );
      final api = TaskFake()
        ..tasks = [
          const TeamTask(
            id: 'task',
            title: 'Prepare the ceremony',
            assigneeId: 'planner',
          ),
        ];
      await open(tester, TeamTasksScreen(peer: planner, api: api));
      expect(find.text('Assign task'), findsNothing);
      await tester.tap(find.byType(Checkbox));
      await tester.pumpAndSettle();
      expect(api.completed, 1);
      expect(find.text('1/1 completed'), findsOneWidget);
      expect(
        tester
            .widget<CheckboxListTile>(find.byType(CheckboxListTile))
            .onChanged,
        isNull,
      );
      api.tasks.add(
        const TeamTask(
          id: 'task2',
          title: 'Check microphones',
          assigneeId: 'planner',
        ),
      );
      await tester.pump(const Duration(seconds: 3));
      await tester.pumpAndSettle();
      expect(find.text('Check microphones'), findsOneWidget);
      await StudioSession.save('other-token', owner);
      await tester.pumpAndSettle();
      expect(find.text('Prepare the ceremony'), findsNothing);
      expect(find.text('Sign in to your team account'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('dashboard task shortcut opens a member task list directly', (
    tester,
  ) async {
    final api = TaskFake();
    await open(tester, TeamMessagesScreen(api: api, openTasks: true));
    expect(find.text('Team tasks'), findsOneWidget);
    await tester.tap(find.text('Maya Khan'));
    await tester.pumpAndSettle();
    expect(find.byType(TeamTasksScreen), findsOneWidget);
    expect(find.byType(DropdownButtonFormField<String>), findsOneWidget);
    expect(find.text('Assign task'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets(
    'Done updates the task once and returning to chat immediately loads the server completion message',
    (tester) async {
      await StudioSession.save(
        'staff-token',
        const StudioUser(
          id: 'planner',
          email: 'maya@example.invalid',
          fullName: 'Maya',
          role: 'organizer_staff',
        ),
      );
      const organizer = TeamChatContact(
        id: 'owner',
        fullName: 'Sarah Ahmed',
        email: 'owner@example.invalid',
        role: 'organizer_owner',
      );
      final api = TaskFake()
        ..tasks = [
          const TeamTask(
            id: 'task',
            title: 'Set up flowers',
            assigneeId: 'planner',
            tenantId: 'wedding-one',
            weddingName: 'Ayesha & Hamza',
          ),
        ];
      const completion = 'Maya completed "Set up flowers" for Ayesha & Hamza.';
      api.onCompleted = () => api.messages.add(
        TeamChatMessage(
          id: 'completion-message',
          senderId: 'planner',
          recipientId: 'owner',
          body: completion,
          createdAt: DateTime.utc(2026, 10, 26),
        ),
      );
      await open(tester, TeamConversationScreen(peer: organizer, api: api));
      await tester.tap(find.byTooltip('Tasks'));
      await tester.pumpAndSettle();
      expect(find.text('Assign task'), findsNothing);
      await tester.tap(find.widgetWithText(FilledButton, 'Done'));
      await tester.pumpAndSettle();
      expect(api.completed, 1);
      expect(find.text('1/1 completed'), findsOneWidget);
      expect(find.widgetWithText(Chip, 'Done'), findsOneWidget);
      expect(
        tester
            .widget<CheckboxListTile>(find.byType(CheckboxListTile))
            .onChanged,
        isNull,
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.text(completion), findsOneWidget);
      expect(
        api.sentIds,
        isEmpty,
        reason:
            'The server sends the automatic message; the app must not send another copy.',
      );
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'failed Done keeps the task pending and allows a successful retry',
    (tester) async {
      await StudioSession.save(
        'staff-token',
        const StudioUser(
          id: 'planner',
          email: 'maya@example.invalid',
          fullName: 'Maya',
          role: 'organizer_staff',
        ),
      );
      final api = TaskFake()
        ..failComplete = true
        ..tasks = [
          const TeamTask(
            id: 'task',
            title: 'Confirm seating',
            assigneeId: 'planner',
            weddingName: 'Ayesha & Hamza',
          ),
        ];
      await open(tester, TeamTasksScreen(peer: planner, api: api));
      await tester.tap(find.widgetWithText(FilledButton, 'Done'));
      await tester.pumpAndSettle();
      expect(find.text('Could not complete task. Try again.'), findsOneWidget);
      expect(
        tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
        isFalse,
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Done'));
      await tester.pumpAndSettle();
      expect(api.completed, 2);
      expect(find.text('1/1 completed'), findsOneWidget);
      expect(find.widgetWithText(Chip, 'Done'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  test('mobile task client uses authenticated shared endpoints', () async {
    await AppConfig.setApiBaseUrl('http://localhost:4000/api');
    final paths = <String>[];
    final api = PlatformApi.forTesting(
      MockClient((request) async {
        paths.add(request.url.path);
        expect(request.headers['Authorization'], 'Bearer token');
        if (request.url.path.endsWith('/task-weddings')) {
          return http.Response(
            jsonEncode([
              {'id': 'wedding-one', 'name': 'Ayesha & Hamza'},
            ]),
            200,
          );
        }
        final task = {
          'id': 'task',
          'title': 'Prepare flowers',
          'assigneeId': 'planner',
          'completedAt': request.url.path.endsWith('/complete')
              ? '2026-10-26T10:00:00Z'
              : null,
        };
        if (request.method == 'GET') {
          return http.Response(jsonEncode([task]), 200);
        }
        if (!request.url.path.endsWith('/complete')) {
          expect(jsonDecode(request.body), {
            'title': 'Prepare flowers',
            'clientTaskId': 'retry-id',
            'tenantId': 'wedding-one',
            'dueAt': '2027-01-01T12:00:00Z',
          });
        }
        return http.Response(jsonEncode(task), 201);
      }),
    );
    expect((await api.taskWeddings()).single.name, 'Ayesha & Hamza');
    expect((await api.chatTasks('planner')).single.title, 'Prepare flowers');
    await api.createChatTask(
      'planner',
      title: 'Prepare flowers',
      clientTaskId: 'retry-id',
      tenantId: 'wedding-one',
      dueAt: '2027-01-01T12:00:00Z',
    );
    expect(
      (await api.completeChatTask('planner', 'task')).completedAt,
      isNotNull,
    );
    expect(paths, [
      '/api/platform/team-chat/task-weddings',
      '/api/platform/team-chat/planner/tasks',
      '/api/platform/team-chat/planner/tasks',
      '/api/platform/team-chat/planner/tasks/task/complete',
    ]);
  });
}

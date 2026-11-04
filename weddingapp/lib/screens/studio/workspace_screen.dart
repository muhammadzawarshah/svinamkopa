import 'package:flutter/material.dart';
import '../../config/studio_session.dart';
import '../../config/workspace_access.dart';
import '../../services/push_service.dart';
import '../../widgets/workspace_ui.dart';
import 'team_messages_screen.dart';
import 'notifications_screen.dart';
import 'studio_auth_screen.dart';
import '../../config/legal_links.dart';
import 'workspace_reports.dart';
import 'organizer_workspace.dart';

const workspaceTitles = {
  'home': 'Weddings',
  'overview': 'Overview',
  'sales': 'Sales dashboard',
  'marketing': 'Marketing dashboard',
  'finance': 'Finance dashboard',
  'accounts': 'Accounts',
  'organizers': 'Organizers',
  'payments': 'Payments',
  'logins': 'Sign-in activity',
  'messages': 'Messages',
  'announcements': 'Announcements',
  'packages': 'Packages & rates',
  'images': 'Website images',
  'profile': 'My profile',
  'monitoring': 'System monitoring',
  'services': 'Integrations',
  'credit-monitoring': 'Credit monitoring',
  'activity': 'System activity',
  'notifications': 'Notifications',
  'tasks': 'Tasks',
  'calendar': 'Calendar',
  'budgets': 'Wedding budgets',
  'meetings': 'Meetings',
  'enquiries': 'Enquiries',
  'team': 'Team',
  'branding': 'Branding',
  'credits': 'Credits & packages',
  'appearance': 'Appearance',
  'planning': 'Wedding plan & approvals',
  'guests': 'Guest access',
};
IconData workspaceIcon(String section) => switch (section) {
  'messages' => Icons.chat_bubble_outline_rounded,
  'calendar' || 'meetings' => Icons.calendar_month_outlined,
  'budgets' || 'finance' || 'payments' => Icons.account_balance_wallet_outlined,
  'team' || 'accounts' || 'guests' => Icons.people_outline_rounded,
  'profile' => Icons.person_outline_rounded,
  'tasks' || 'planning' => Icons.checklist_rounded,
  'sales' || 'marketing' => Icons.bar_chart_rounded,
  'services' || 'monitoring' => Icons.monitor_heart_outlined,
  'notifications' || 'announcements' => Icons.notifications_none_rounded,
  'credits' || 'credit-monitoring' || 'packages' => Icons.credit_card_outlined,
  'appearance' || 'branding' || 'images' => Icons.palette_outlined,
  _ => Icons.dashboard_outlined,
};
void openWorkspace(
  BuildContext context,
  String section, {
  bool replace = false,
}) {
  final role = StudioSession.user?.role ?? '';
  if (!workspaceSections(role).contains(section)) return;
  final screen = section == 'messages'
      ? TeamMessagesScreen(api: workspaceApiOf(context))
      : section == 'tasks'
      ? TeamMessagesScreen(api: workspaceApiOf(context), openTasks: true)
      : section == 'notifications'
      ? const NotificationsScreen()
      : WorkspaceScreen(section: section);
  final route = MaterialPageRoute<void>(builder: (_) => screen);
  if (replace) {
    Navigator.pushReplacement(context, route);
  } else {
    Navigator.push(context, route);
  }
}

class WorkspaceDrawer extends StatelessWidget {
  const WorkspaceDrawer({
    super.key,
    this.selected = 'home',
    this.replace = false,
  });
  final String selected;
  final bool replace;
  @override
  Widget build(BuildContext context) {
    final user = StudioSession.user;
    return Drawer(
      backgroundColor: workspaceCream,
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(24),
              child: Row(
                children: [
                  const CircleAvatar(
                    backgroundColor: workspaceGreen,
                    child: Icon(Icons.favorite_outline, color: Colors.white),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          user?.fullName ?? 'Svinamkopa',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        Text(
                          workspaceRoleName(user?.role ?? ''),
                          style: const TextStyle(
                            fontSize: 12,
                            color: workspaceGreen,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                children: [
                  if (selected != 'home' &&
                      workspaceSections(user?.role ?? '').contains('home'))
                    ListTile(
                      leading: const Icon(Icons.home_outlined),
                      title: const Text('Weddings'),
                      onTap: () {
                        Navigator.pop(context);
                        Navigator.pop(context);
                      },
                    ),
                  for (final section in workspaceSections(user?.role ?? ''))
                    if (section != 'home')
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 2,
                        ),
                        child: ListTile(
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                          selected: section == selected,
                          selectedTileColor: const Color(0xFFE6EBDD),
                          leading: Icon(workspaceIcon(section)),
                          title: Text(workspaceTitles[section] ?? section),
                          onTap: () {
                            Navigator.pop(context);
                            openWorkspace(context, section, replace: replace);
                          },
                        ),
                      ),
                ],
              ),
            ),
            ListTile(
              leading: const Icon(Icons.logout),
              title: const Text('Sign out'),
              onTap: () async {
                Navigator.pop(context);
                await PushService.instance.stop();
                await StudioSession.clear();
                if (context.mounted) {
                  Navigator.pushAndRemoveUntil(
                    context,
                    MaterialPageRoute(
                      builder: (_) =>
                          const StudioAuthScreen(mode: StudioAuthMode.login),
                    ),
                    (_) => false,
                  );
                }
              },
            ),
          ],
        ),
      ),
    );
  }
}

class WorkspaceScreen extends StatefulWidget {
  const WorkspaceScreen({super.key, this.section});
  final String? section;
  @override
  State<WorkspaceScreen> createState() => _WorkspaceScreenState();
}

class _WorkspaceScreenState extends State<WorkspaceScreen> {
  bool verified = false;
  String? error;
  bool started = false;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!started) {
      started = true;
      verify();
    }
  }

  Future<void> verify() async {
    try {
      await workspaceApiOf(context).me();
      if (mounted) setState(() => verified = true);
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<StudioUser?>(
    valueListenable: StudioSession.account,
    builder: (context, user, _) {
      final allowed = workspaceSections(user?.role ?? '');
      final section = widget.section ?? (allowed.isEmpty ? '' : allowed.first);
      final access =
          verified && StudioSession.isSignedIn && allowed.contains(section);
      return Theme(
        data: ThemeData(
          useMaterial3: true,
          fontFamily: 'Karla',
          scaffoldBackgroundColor: workspaceCream,
          colorScheme: ColorScheme.fromSeed(
            seedColor: workspaceGreen,
            primary: workspaceGreen,
            surface: Colors.white,
          ),
          inputDecorationTheme: InputDecorationTheme(
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
          ),
          filledButtonTheme: FilledButtonThemeData(
            style: FilledButton.styleFrom(minimumSize: const Size(48, 48)),
          ),
        ),
        child: Scaffold(
          appBar: AppBar(
            backgroundColor: workspaceCream,
            title: Text(
              workspaceTitles[section] ?? 'Workspace',
              style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w600),
            ),
            actions: [
              if (Navigator.canPop(context))
                IconButton(
                  tooltip: 'Back to home',
                  icon: const Icon(Icons.home_outlined),
                  onPressed: () => Navigator.pop(context),
                ),
            ],
          ),
          drawer: access
              ? WorkspaceDrawer(selected: section, replace: true)
              : null,
          body: !verified
              ? Center(
                  child: error == null
                      ? const CircularProgressIndicator()
                      : Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(error!),
                              TextButton(
                                onPressed: verify,
                                child: const Text('Retry'),
                              ),
                            ],
                          ),
                        ),
                )
              : !access
              ? Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'This workspace is not available for your account.',
                      ),
                      TextButton(
                        onPressed: () => Navigator.pushAndRemoveUntil(
                          context,
                          MaterialPageRoute(
                            builder: (_) => const StudioAuthScreen(
                              mode: StudioAuthMode.login,
                            ),
                          ),
                          (_) => false,
                        ),
                        child: const Text('Sign in'),
                      ),
                    ],
                  ),
                )
              : section == 'messages'
              ? TeamMessagesScreen(api: workspaceApiOf(context), embedded: true)
              : SafeArea(
                  child: Align(
                    alignment: Alignment.topCenter,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 1000),
                      child: SingleChildScrollView(
                        padding: const EdgeInsets.fromLTRB(18, 12, 18, 28),
                        child: KeyedSubtree(
                          key: ValueKey('${user?.id}:$section'),
                          child: _content(section),
                        ),
                      ),
                    ),
                  ),
                ),
        ),
      );
    },
  );
  Widget _content(String section) => switch (section) {
    'sales' || 'marketing' || 'finance' => BusinessReportView(kind: section),
    'overview' => const AdminOverviewView(),
    'accounts' ||
    'organizers' ||
    'payments' ||
    'logins' => AdminDirectoryView(kind: section),
    'monitoring' ||
    'services' ||
    'credit-monitoring' ||
    'activity' => DeveloperView(section: section),
    'profile' => const WorkspaceProfile(),
    'announcements' => const AnnouncementView(),
    'packages' => const PackageManagementView(),
    'images' => const MarketingImagesView(),
    'budgets' => const OrganizerBudgetView(),
    'meetings' => const OrganizerMeetingsView(),
    'calendar' || 'enquiries' || 'planning' => PlanningView(mode: section),
    'team' => const OrganizerTeamView(),
    'branding' ||
    'appearance' => OrganizerBrandView(appearance: section == 'appearance'),
    'credits' => const OrganizerCreditsView(),
    'guests' => const GuestAccessView(),
    _ => const WorkspaceEmpty('Choose a section from your workspace menu.'),
  };
}

class WorkspaceProfile extends StatelessWidget {
  const WorkspaceProfile({super.key});
  @override
  Widget build(BuildContext context) {
    final user = StudioSession.user;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        WorkspaceRow(
          title: user?.fullName ?? '',
          subtitle:
              '${user?.email ?? ''}\n${workspaceRoleName(user?.role ?? '')}',
        ),
        FilledButton.icon(
          onPressed: () => workspaceForm(
            context,
            title: 'Change password',
            fields: const [
              EntryField(
                'currentPassword',
                'Current password',
                type: 'password',
              ),
              EntryField('password', 'New password', type: 'password'),
              EntryField('confirm', 'Confirm new password', type: 'password'),
            ],
            save: (values) async {
              if (values['password'] != values['confirm']) {
                throw const FormatException('Passwords do not match.');
              }
              if (values['password']!.length < 8) {
                throw const FormatException('Use at least 8 characters.');
              }
              await workspaceApiOf(context).changeWorkspacePassword(
                values['currentPassword']!,
                values['password']!,
              );
            },
          ),
          icon: const Icon(Icons.lock_outline),
          label: const Text('Change password'),
        ),
        const SizedBox(height: 16),
        const LegalLinksRow(),
        TextButton.icon(
          onPressed: () async {
            final deleted = await workspaceForm(
              context,
              title: 'Delete account',
              fields: const [
                EntryField(
                  'password',
                  'Confirm your password',
                  type: 'password',
                ),
              ],
              save: (v) async {
                await workspaceApiOf(context).deleteAccount(v['password']!);
              },
            );
            if (deleted && context.mounted) {
              await PushService.instance.stop();
              await StudioSession.clear();
              if (context.mounted) {
                Navigator.pushAndRemoveUntil(
                  context,
                  MaterialPageRoute(
                    builder: (_) =>
                        const StudioAuthScreen(mode: StudioAuthMode.login),
                  ),
                  (_) => false,
                );
              }
            }
          },
          icon: const Icon(Icons.delete_outline),
          label: const Text('Delete my account'),
        ),
      ],
    );
  }
}

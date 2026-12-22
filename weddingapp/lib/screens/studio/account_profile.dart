import 'package:flutter/material.dart';

import '../../config/legal_links.dart';
import '../../config/studio_session.dart';
import '../../config/workspace_access.dart';
import '../../l10n/i18n.dart';
import '../../models/team_chat_models.dart';
import '../../services/platform_api.dart';
import '../../services/push_service.dart';
import '../../widgets/language_toggle.dart';
import '../../widgets/workspace_ui.dart';
import 'studio_auth_screen.dart';
import 'workspace_screen.dart';

const _ink = Color(0xFF2F3A30);
const _muted = Color(0xFF5C5F55);
const _line = Color(0xFFE6E7DF);

/// The role line the website prints on a profile: a team member's job, the
/// organiser, the administrator, or the platform role's own name.
String profileRoleLabel(StudioUser? user) {
  final role = user?.role ?? '';
  if (role == 'organizer_staff') {
    final job = user?.jobRole?.trim() ?? '';
    final preset = teamChatRoleLabels[job];
    if (preset != null) return tr(preset);
    return job.isEmpty ? tr('Other') : job;
  }
  if (role == 'organizer_owner') return tr('Wedding organiser');
  if (role == 'platform_super_admin') return tr('Administrator');
  return workspaceRoleName(role);
}

/// "My profile" for organisers, team members and platform staff, and
/// "Account settings" for a couple, laid out like the website's
/// `/organizer/profile` and `/dashboard/account` pages, plus the app's own
/// language choice.
class WorkspaceProfile extends StatefulWidget {
  const WorkspaceProfile({super.key});

  @override
  State<WorkspaceProfile> createState() => _WorkspaceProfileState();
}

class _WorkspaceProfileState extends State<WorkspaceProfile> {
  StudioUser? _user = StudioSession.user;
  String _message = '';

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  /// Re-reads the account, as the website does on every visit, so a changed
  /// name or job role shows without signing out.
  Future<void> _refresh() async {
    try {
      final account = await PlatformApi.instance.me();
      if (mounted) setState(() => _user = account.user);
    } catch (_) {
      // Offline or briefly unreachable: the saved identity is still right.
    }
  }

  bool get _isCouple => const {'owner', 'client'}.contains(_user?.role);

  Future<void> _changePassword() async {
    final changed = await workspaceForm(
      context,
      title: tr('Change password'),
      fields: [
        EntryField('currentPassword', tr('Current password'), type: 'password'),
        EntryField('password', tr('New password'), type: 'password'),
        EntryField('confirm', tr('Confirm new password'), type: 'password'),
      ],
      save: (values) async {
        if (values['password'] != values['confirm']) {
          throw FormatException(tr('Passwords do not match.'));
        }
        if (values['password']!.length < 8) {
          throw FormatException(tr('Use at least 8 characters.'));
        }
        await workspaceApiOf(context).changeWorkspacePassword(
          values['currentPassword']!,
          values['password']!,
        );
      },
    );
    if (changed && mounted) {
      setState(
        () =>
            _message = 'Password changed. Other devices have been signed out.',
      );
    }
  }

  Future<void> _signOut() async {
    await PushService.instance.stop();
    await StudioSession.clear();
    if (!mounted) return;
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(
        builder: (_) => const StudioAuthScreen(mode: StudioAuthMode.login),
      ),
      (_) => false,
    );
  }

  Future<void> _deleteAccount() async {
    final consequence = _user?.role == 'owner'
        ? tr(
            'Your wedding, its website, guest photos, videos and comments, and all guest logins will be deleted with it.',
          )
        : tr(
            'Your login and personal details will be deleted. Weddings you helped build stay available to their couples.',
          );
    final proceed = await workspaceConfirm(
      context,
      tr('Delete your account?'),
      trArgs('This cannot be undone. {0}', [consequence]),
    );
    if (!proceed || !mounted) return;
    final deleted = await workspaceForm(
      context,
      title: tr('Delete account'),
      fields: [
        EntryField('password', tr('Confirm your password'), type: 'password'),
      ],
      save: (v) async {
        await workspaceApiOf(context).deleteAccount(v['password']!);
      },
    );
    if (!deleted || !mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    await _signOut();
    messenger.showSnackBar(
      SnackBar(content: Text(tr('Your account has been deleted.'))),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = _user;
    final role = profileRoleLabel(user);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _Header(
          eyebrow: tr('Your account'),
          title: _isCouple ? tr('Account settings') : tr('My profile'),
          subtitle: _isCouple
              ? tr('Your profile and sign-in security.')
              : tr('Your details, team role and sign-in security.'),
        ),
        WorkspaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (_isCouple)
                Text(
                  tr('Your profile'),
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w600,
                    color: _ink,
                  ),
                )
              else
                Row(
                  children: [
                    const CircleAvatar(
                      radius: 26,
                      backgroundColor: Color(0xFFEFF1EA),
                      child: Icon(
                        Icons.person_outline_rounded,
                        color: workspaceGreen,
                        size: 26,
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            (user?.fullName.trim().isNotEmpty ?? false)
                                ? user!.fullName
                                : tr('My account'),
                            style: const TextStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.w600,
                              color: _ink,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            role,
                            style: const TextStyle(
                              fontSize: 14.5,
                              color: workspaceGreen,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              const SizedBox(height: 14),
              const Divider(height: 1, color: _line),
              _Detail(
                icon: Icons.person_outline_rounded,
                label: tr('Full name'),
                value: user?.fullName ?? '',
              ),
              _Detail(
                icon: Icons.mail_outline_rounded,
                label: tr('Email address'),
                value: user?.email ?? '',
              ),
              if (_isCouple)
                _Detail(
                  icon: Icons.favorite_outline_rounded,
                  label: tr('Account'),
                  value: user?.role == 'client'
                      ? tr('Organiser-managed wedding')
                      : tr('Wedding owner'),
                )
              else
                _Detail(
                  icon: Icons.verified_user_outlined,
                  label: tr('Role'),
                  value: role,
                ),
              if (!_isCouple && (user?.organizationName?.isNotEmpty ?? false))
                _Detail(
                  icon: Icons.business_outlined,
                  label: tr('Company'),
                  value: user!.organizationName!,
                ),
            ],
          ),
        ),
        if (user?.role == 'organizer_owner')
          _ActionCard(
            icon: Icons.business_outlined,
            title: tr('Company Branding & Logo'),
            body: tr(
              'Manage your company name and logo displayed on your client weddings.',
            ),
            action: tr('Manage branding'),
            onPressed: () => openWorkspace(context, 'branding'),
          ),
        _SectionTitle(_isCouple ? tr('Sign-in & security') : tr('Security')),
        _ActionCard(
          icon: Icons.key_outlined,
          title: tr('Password'),
          body: tr(
            'Change the password you use to sign in to your wedding dashboard.',
          ),
          note: _message.isEmpty ? null : tr(_message),
          action: tr('Change password'),
          onPressed: _changePassword,
        ),
        _SectionTitle(tr('Language')),
        WorkspaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                tr('App language'),
                style: const TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 15,
                  color: _ink,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                tr('Choose the language the app is shown in on this phone.'),
                style: const TextStyle(
                  fontSize: 14.5,
                  color: _muted,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 14),
              const SizedBox(width: double.infinity, child: LanguageSelector()),
            ],
          ),
        ),
        const SizedBox(height: 6),
        OutlinedButton.icon(
          onPressed: _signOut,
          icon: const Icon(Icons.logout_rounded),
          label: Text(tr('Sign out')),
          style: OutlinedButton.styleFrom(
            foregroundColor: _ink,
            padding: const EdgeInsets.symmetric(vertical: 14),
            side: const BorderSide(color: _line),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
          ),
        ),
        _SectionTitle(tr('Delete account')),
        _DeleteAccountCard(onPressed: _deleteAccount),
        const SizedBox(height: 12),
        const LegalLinksRow(),
      ],
    );
  }
}

const _danger = Color(0xFFB0413E);

/// A clearly visible way to delete the account from inside the app, as the
/// App Store and Google Play require. The two-step confirmation lives in
/// `_deleteAccount`.
class _DeleteAccountCard extends StatelessWidget {
  const _DeleteAccountCard({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 14),
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      color: const Color(0xFFFBF1F0),
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: const Color(0xFFEBCBC8)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: const Color(0xFFF5DEDB),
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(Icons.delete_outline, size: 19, color: _danger),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                tr(
                  'Permanently delete your account and personal data. This cannot be undone.',
                ),
                style: const TextStyle(
                  fontSize: 14.5,
                  color: _ink,
                  height: 1.45,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            key: const ValueKey('delete-account'),
            onPressed: onPressed,
            icon: const Icon(Icons.delete_outline),
            label: Text(tr('Delete my account')),
            style: OutlinedButton.styleFrom(
              foregroundColor: _danger,
              side: const BorderSide(color: _danger),
              padding: const EdgeInsets.symmetric(vertical: 13),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
        ),
      ],
    ),
  );
}

class _Header extends StatelessWidget {
  const _Header({
    required this.eyebrow,
    required this.title,
    required this.subtitle,
  });

  final String eyebrow, title, subtitle;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          eyebrow.toUpperCase(),
          style: const TextStyle(
            fontSize: 12.5,
            letterSpacing: 1.6,
            fontWeight: FontWeight.w600,
            color: workspaceGreen,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          title,
          style: const TextStyle(
            fontFamily: 'Cormorant Garamond',
            fontSize: 32,
            fontWeight: FontWeight.w600,
            color: _ink,
            height: 1.1,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          subtitle,
          style: const TextStyle(fontSize: 14, color: _muted, height: 1.45),
        ),
      ],
    ),
  );
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(2, 10, 2, 10),
    child: Text(
      text,
      style: const TextStyle(
        fontFamily: 'Cormorant Garamond',
        fontSize: 22,
        fontWeight: FontWeight.w600,
        color: _ink,
      ),
    ),
  );
}

class _Detail extends StatelessWidget {
  const _Detail({required this.icon, required this.label, required this.value});

  final IconData icon;
  final String label, value;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 12),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: _line)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(icon, size: 14, color: _muted),
            const SizedBox(width: 6),
            Text(label, style: const TextStyle(fontSize: 13.5, color: _muted)),
          ],
        ),
        const SizedBox(height: 4),
        SelectableText(
          value.isEmpty ? '—' : value,
          style: const TextStyle(fontSize: 15, color: _ink),
        ),
      ],
    ),
  );
}

class _ActionCard extends StatelessWidget {
  const _ActionCard({
    required this.icon,
    required this.title,
    required this.body,
    required this.action,
    required this.onPressed,
    this.note,
  });

  final IconData icon;
  final String title, body, action;
  final String? note;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => WorkspaceCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: const Color(0xFFEFF1EA),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, size: 19, color: workspaceGreen),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 15,
                      color: _ink,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    body,
                    style: const TextStyle(
                      fontSize: 14.5,
                      color: _muted,
                      height: 1.45,
                    ),
                  ),
                  if (note != null) ...[
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        const Icon(
                          Icons.check_circle_outline,
                          size: 15,
                          color: workspaceGreen,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            note!,
                            style: const TextStyle(
                              fontSize: 14,
                              color: workspaceGreen,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        SizedBox(
          width: double.infinity,
          child: FilledButton(
            onPressed: onPressed,
            style: FilledButton.styleFrom(
              backgroundColor: workspaceGreen,
              padding: const EdgeInsets.symmetric(vertical: 13),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
            child: Text(action),
          ),
        ),
      ],
    ),
  );
}

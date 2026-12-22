import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/media_image.dart';
import '../widgets/paper_background.dart';
import 'media_viewer_screen.dart';
import '../l10n/i18n.dart';

class AdminDashboardScreen extends StatefulWidget {
  const AdminDashboardScreen({required this.admin, super.key});

  final AdminUser admin;

  @override
  State<AdminDashboardScreen> createState() => _AdminDashboardScreenState();
}

class _AdminDashboardScreenState extends State<AdminDashboardScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 6, vsync: this);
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
          title: Text(tr('Wedding dashboard')),
          bottom: TabBar(
            controller: _tabController,
            isScrollable: true,
            indicatorColor: WeddingColors.roseSoft,
            labelColor: WeddingColors.roseSoft,
            unselectedLabelColor: Colors.white70,
            tabs: [
              Tab(icon: Icon(Icons.settings), text: tr('Settings')),
              Tab(icon: Icon(Icons.event), text: tr('Events')),
              Tab(icon: Icon(Icons.family_restroom), text: tr('Family')),
              Tab(icon: Icon(Icons.rate_review), text: tr('Moderation')),
              Tab(icon: Icon(Icons.vpn_key), text: tr('Access Codes')),
              Tab(icon: Icon(Icons.view_carousel), text: tr('Carousel')),
            ],
          ),
        ),
        body: TabBarView(
          controller: _tabController,
          children: [
            _WeddingSettingsPanel(admin: widget.admin),
            _EventsManagerPanel(admin: widget.admin),
            _FamilyManagerPanel(admin: widget.admin),
            _ModerationPanel(admin: widget.admin),
            _AccessCodesPanel(admin: widget.admin),
            const _CarouselManagerPanel(),
          ],
        ),
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 1. WEDDING SETTINGS PANEL
// -----------------------------------------------------------------------------

class _WeddingSettingsPanel extends StatefulWidget {
  const _WeddingSettingsPanel({required this.admin});

  final AdminUser admin;

  @override
  State<_WeddingSettingsPanel> createState() => _WeddingSettingsPanelState();
}

class _WeddingSettingsPanelState extends State<_WeddingSettingsPanel> {
  final _brideController = TextEditingController();
  final _groomController = TextEditingController();
  final _dateController = TextEditingController();
  final _venueNameController = TextEditingController();
  final _venueAddressController = TextEditingController();
  final _streamUrlController = TextEditingController();
  final _streamTitleController = TextEditingController();
  final _audioUrlController = TextEditingController();
  final _giftUrlController = TextEditingController();
  final _mapUrlController = TextEditingController();

  bool _liveIsActive = false;
  bool _loading = true;
  bool _saving = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _loadSettings();
  }

  Future<void> _loadSettings() async {
    final overview = await ApiService.instance.fetchOverview();
    if (!mounted) return;
    setState(() {
      _brideController.text = overview.brideName;
      _groomController.text = overview.groomName;
      _dateController.text = overview.weddingDate;
      _venueNameController.text = overview.venueName;
      _venueAddressController.text = overview.venueAddress;
      _streamUrlController.text = overview.streamUrl;
      _streamTitleController.text = overview.liveTitle;
      _audioUrlController.text = overview.audioUrl;
      _giftUrlController.text = overview.giftUrl;
      _mapUrlController.text = overview.mapUrl;
      _liveIsActive = overview.liveIsActive;
      _loading = false;
    });
  }

  Future<void> _saveSettings() async {
    if (_saving) return;
    setState(() {
      _saving = true;
      _message = null;
    });

    final dto = <String, dynamic>{
      'brideName': _brideController.text.trim(),
      'groomName': _groomController.text.trim(),
      'weddingDate': _dateController.text.trim(),
      'venueName': _venueNameController.text.trim(),
      'venueAddress': _venueAddressController.text.trim(),
      'streamUrl': _streamUrlController.text.trim(),
      'liveTitle': _streamTitleController.text.trim(),
      'liveIsActive': _liveIsActive,
      'audioUrl': _audioUrlController.text.trim(),
      'giftUrl': _giftUrlController.text.trim(),
      'mapUrl': _mapUrlController.text.trim(),
    };

    final ok = await ApiService.instance.updateWeddingSettings(dto);
    if (!mounted) return;
    setState(() {
      _saving = false;
      _message = ok
          ? tr('Wedding settings saved ✓')
          : tr('Save failed. Check your connection and try again.');
    });
  }

  @override
  void dispose() {
    _brideController.dispose();
    _groomController.dispose();
    _dateController.dispose();
    _venueNameController.dispose();
    _venueAddressController.dispose();
    _streamUrlController.dispose();
    _streamTitleController.dispose();
    _audioUrlController.dispose();
    _giftUrlController.dispose();
    _mapUrlController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: SectionCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SectionTitle(
              title: tr('General Wedding Settings'),
              subtitle:
                  tr('Update couple names, dates, venue, stream links & audio song.'),
            ),
            const SizedBox(height: 16),

            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _brideController,
                    decoration: InputDecoration(labelText: tr('Bride Name')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextField(
                    controller: _groomController,
                    decoration: InputDecoration(labelText: tr('Groom Name')),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _dateController,
              readOnly: true,
              onTap: () async {
                final current =
                    DateTime.tryParse(_dateController.text) ?? DateTime.now();
                final date = await showDatePicker(
                  context: context,
                  initialDate: current.year < 2000 || current.year > 2100
                      ? DateTime.now()
                      : current,
                  firstDate: DateTime(2000),
                  lastDate: DateTime(2100, 12, 31),
                );
                if (date != null && mounted) {
                  setState(
                    () => _dateController.text =
                        '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}',
                  );
                }
              },
              decoration: InputDecoration(
                labelText: tr('Wedding date'),
                helperText:
                    tr('Moving the date keeps your wedding data and alerts the administrator.'),
                helperMaxLines: 3,
                suffixIcon: Icon(Icons.calendar_month_outlined),
              ),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _venueNameController,
              decoration: InputDecoration(labelText: tr('Venue Name')),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _venueAddressController,
              decoration: InputDecoration(labelText: tr('Venue Address')),
            ),
            const SizedBox(height: 16),

            const Divider(),
            const SizedBox(height: 8),
            Text(
              tr('Live Broadcast & Media Settings'),
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
            ),
            const SizedBox(height: 12),

            SwitchListTile(
              title: Text(tr('Live Stream Active')),
              subtitle: Text(
                tr('Toggles the red LIVE NOW banner for all app guests'),
              ),
              value: _liveIsActive,
              activeThumbColor: WeddingColors.red,
              onChanged: (val) => setState(() => _liveIsActive = val),
            ),
            const SizedBox(height: 8),

            TextField(
              controller: _streamUrlController,
              decoration: InputDecoration(
                labelText: tr('Live Stream URL (HLS .m3u8 / MP4 / YouTube)'),
              ),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _streamTitleController,
              decoration: InputDecoration(labelText: tr('Live Stream Title')),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _audioUrlController,
              decoration: InputDecoration(
                labelText: tr('Background Wedding Song URL (.mp3 / .m4a)'),
              ),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _giftUrlController,
              decoration: InputDecoration(
                labelText: tr('Gift Registry Link'),
              ),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _mapUrlController,
              decoration: InputDecoration(labelText: tr('Google Maps Link')),
            ),
            const SizedBox(height: 20),

            ElevatedButton.icon(
              onPressed: _saving ? null : _saveSettings,
              icon: _saving
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.save),
              label: Text(_saving ? tr('Saving...') : tr('Save Settings')),
            ),

            if (_message != null) ...[
              const SizedBox(height: 12),
              Text(
                _message!,
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: _message!.endsWith('✓')
                      ? WeddingColors.green
                      : WeddingColors.red,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 2. EVENTS MANAGER PANEL
// -----------------------------------------------------------------------------

class _EventsManagerPanel extends StatefulWidget {
  const _EventsManagerPanel({required this.admin});

  final AdminUser admin;

  @override
  State<_EventsManagerPanel> createState() => _EventsManagerPanelState();
}

class _EventsManagerPanelState extends State<_EventsManagerPanel> {
  late Future<List<WeddingEvent>> _eventsFuture;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _eventsFuture = ApiService.instance.fetchEvents();
    });
  }

  void _showEventDialog({WeddingEvent? event}) {
    final titleCtrl = TextEditingController(text: event?.title ?? '');
    final dateCtrl = TextEditingController(text: event?.date ?? '');
    final timeCtrl = TextEditingController(text: event?.time ?? '');
    final venueCtrl = TextEditingController(text: event?.venue ?? '');
    final descCtrl = TextEditingController(text: event?.description ?? '');
    final streamCtrl = TextEditingController(text: event?.streamUrl ?? '');

    showDialog<void>(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          title: Text(event == null ? tr('Add Event') : tr('Edit Event')),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  decoration: InputDecoration(labelText: tr('Title')),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: dateCtrl,
                  decoration: InputDecoration(
                    labelText: tr('Date (e.g. 17/07/2026)'),
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: timeCtrl,
                  decoration: InputDecoration(
                    labelText: tr('Time (e.g. 18:00)'),
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: venueCtrl,
                  decoration: InputDecoration(labelText: tr('Venue')),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: descCtrl,
                  decoration: InputDecoration(labelText: tr('Description')),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: streamCtrl,
                  decoration: InputDecoration(
                    labelText: tr('Stream URL (optional)'),
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(tr('Cancel')),
            ),
            ElevatedButton(
              onPressed: () async {
                final dto = {
                  'title': titleCtrl.text.trim(),
                  'eventDate': dateCtrl.text.trim(),
                  'eventTime': timeCtrl.text.trim(),
                  'venue': venueCtrl.text.trim(),
                  'description': descCtrl.text.trim(),
                  'streamUrl': streamCtrl.text.trim(),
                };
                if (titleCtrl.text.trim().isNotEmpty) {
                  await ApiService.instance.createEvent(dto);
                  _reload();
                  if (ctx.mounted) Navigator.pop(ctx);
                }
              },
              child: Text(tr('Save')),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                tr('Wedding Events'),
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              ElevatedButton.icon(
                onPressed: () => _showEventDialog(),
                icon: const Icon(Icons.add),
                label: Text(tr('Add Event')),
              ),
            ],
          ),
          const SizedBox(height: 16),

          FutureBuilder<List<WeddingEvent>>(
            future: _eventsFuture,
            builder: (context, snapshot) {
              final events = snapshot.data ?? const <WeddingEvent>[];
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (events.isEmpty) {
                return SectionCard(
                  child: Text(
                    tr('No events created yet. Tap "Add Event" to create one.'),
                  ),
                );
              }
              return Column(
                children: [
                  for (final ev in events) ...[
                    SectionCard(
                      child: ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          ev.title,
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        subtitle: Text(
                          trArgs('{0} at {1} • {2}', [ev.date, ev.time, ev.venue]),
                        ),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              icon: const Icon(
                                Icons.edit,
                                color: WeddingColors.rose,
                              ),
                              onPressed: () => _showEventDialog(event: ev),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 3. FAMILY MANAGER PANEL
// -----------------------------------------------------------------------------

class _FamilyManagerPanel extends StatefulWidget {
  const _FamilyManagerPanel({required this.admin});

  final AdminUser admin;

  @override
  State<_FamilyManagerPanel> createState() => _FamilyManagerPanelState();
}

class _FamilyManagerPanelState extends State<_FamilyManagerPanel> {
  late Future<List<FamilyMember>> _familyFuture;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _familyFuture = ApiService.instance.fetchFamily();
    });
  }

  void _showFamilyDialog() {
    final nameCtrl = TextEditingController();
    final relationCtrl = TextEditingController();
    final sideCtrl = TextEditingController(text: tr('Bride Side'));
    final imageCtrl = TextEditingController();

    showDialog<void>(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          title: Text(tr('Add Family Member')),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: InputDecoration(labelText: tr('Name')),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: relationCtrl,
                  decoration: InputDecoration(
                    labelText: tr('Relation (e.g. Mother)'),
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: sideCtrl,
                  decoration: InputDecoration(
                    labelText: tr('Side (Bride Side / Groom Side)'),
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: imageCtrl,
                  decoration: InputDecoration(labelText: tr('Image URL')),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(tr('Cancel')),
            ),
            ElevatedButton(
              onPressed: () async {
                if (nameCtrl.text.trim().isNotEmpty) {
                  await ApiService.instance.createFamily({
                    'name': nameCtrl.text.trim(),
                    'relation': relationCtrl.text.trim(),
                    'side': sideCtrl.text.trim(),
                    'imageUrl': imageCtrl.text.trim(),
                  });
                  _reload();
                  if (ctx.mounted) Navigator.pop(ctx);
                }
              },
              child: Text(tr('Save')),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                tr('Family Members'),
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              ElevatedButton.icon(
                onPressed: _showFamilyDialog,
                icon: const Icon(Icons.add),
                label: Text(tr('Add Member')),
              ),
            ],
          ),
          const SizedBox(height: 16),

          FutureBuilder<List<FamilyMember>>(
            future: _familyFuture,
            builder: (context, snapshot) {
              final family = snapshot.data ?? const <FamilyMember>[];
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (family.isEmpty) {
                return SectionCard(
                  child: Text(
                    tr('No family members listed. Tap "Add Member" to add one.'),
                  ),
                );
              }
              return Column(
                children: [
                  for (final fm in family) ...[
                    SectionCard(
                      child: ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: CircleAvatar(
                          child: Text(fm.name.isNotEmpty ? fm.name[0] : 'F'),
                        ),
                        title: Text(
                          fm.name,
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        subtitle: Text('${fm.relation} (${fm.side})'),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 4. MODERATION PANEL (Pending uploads & Chatbot Handoff questions)
// -----------------------------------------------------------------------------

class _ModerationPanel extends StatefulWidget {
  const _ModerationPanel({required this.admin});

  final AdminUser admin;

  @override
  State<_ModerationPanel> createState() => _ModerationPanelState();
}

class _ModerationPanelState extends State<_ModerationPanel> {
  late Future<List<GuestUpload>?> _uploadsFuture;
  late Future<List<SupportQuestion>?> _questionsFuture;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _uploadsFuture = ApiService.instance.fetchUploads();
      _questionsFuture = ApiService.instance.fetchHandoffs();
    });
  }

  Future<void> _moderate(GuestUpload upload, UploadStatus status) async {
    await ApiService.instance.moderateUpload(
      id: upload.id,
      status: status,
      moderatedBy: widget.admin.name,
    );
    _reload();
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionTitle(
            title: tr('Guest Media Moderation'),
            subtitle:
                tr('Approve or reject guest photos/videos before they appear on the public feed.'),
          ),
          const SizedBox(height: 12),

          FutureBuilder<List<GuestUpload>?>(
            future: _uploadsFuture,
            builder: (context, snapshot) {
              final uploads = snapshot.data ?? const <GuestUpload>[];
              if (uploads.isEmpty) {
                return SectionCard(
                  child: Text(tr('No guest uploads awaiting moderation.')),
                );
              }
              return Column(
                children: [
                  for (final u in uploads) ...[
                    SectionCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            u.caption,
                            style: const TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 16,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(trArgs('Uploaded by {0} ({1})', [u.guestName, u.type])),
                          if (u.hasMedia) ...[
                            const SizedBox(height: 10),
                            GestureDetector(
                              onTap: () {
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => MediaViewerScreen(
                                      source: u.fileUrl!,
                                      title: u.caption,
                                      isVideo: u.isVideo,
                                    ),
                                  ),
                                );
                              },
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(8),
                                child: AspectRatio(
                                  aspectRatio: 1.6,
                                  child: u.isVideo
                                      ? const ColoredBox(
                                          color: Colors.black54,
                                          child: Icon(
                                            Icons.play_circle_fill,
                                            color: Colors.white,
                                            size: 48,
                                          ),
                                        )
                                      : MediaImage(source: u.fileUrl!),
                                ),
                              ),
                            ),
                          ],
                          if (u.status == UploadStatus.pending) ...[
                            const SizedBox(height: 12),
                            Row(
                              children: [
                                Expanded(
                                  child: OutlinedButton(
                                    onPressed: () =>
                                        _moderate(u, UploadStatus.rejected),
                                    child: Text(tr('Reject')),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: ElevatedButton(
                                    onPressed: () =>
                                        _moderate(u, UploadStatus.approved),
                                    child: Text(tr('Approve')),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 5. ACCESS CODES PANEL
// -----------------------------------------------------------------------------

class _AccessCodesPanel extends StatefulWidget {
  const _AccessCodesPanel({required this.admin});

  final AdminUser admin;

  @override
  State<_AccessCodesPanel> createState() => _AccessCodesPanelState();
}

class _AccessCodesPanelState extends State<_AccessCodesPanel> {
  late Future<List<AccessCodeItem>> _codesFuture;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _codesFuture = ApiService.instance.fetchAccessCodes();
    });
  }

  void _showAddCodeDialog() {
    final codeCtrl = TextEditingController();
    final roleCtrl = TextEditingController(text: 'guest');
    final labelCtrl = TextEditingController();

    showDialog<void>(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          title: Text(tr('Create Access Code')),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: codeCtrl,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: tr('4-Digit Code (e.g. 5555)'),
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: labelCtrl,
                decoration: InputDecoration(
                  labelText: tr('Label / Note (e.g. Groom Family)'),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(tr('Cancel')),
            ),
            ElevatedButton(
              onPressed: () async {
                if (codeCtrl.text.trim().isNotEmpty) {
                  await ApiService.instance.createAccessCode({
                    'code': codeCtrl.text.trim(),
                    'role': roleCtrl.text.trim(),
                    'label': labelCtrl.text.trim(),
                  });
                  _reload();
                  if (ctx.mounted) Navigator.pop(ctx);
                }
              },
              child: Text(tr('Create')),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                tr('Access Codes'),
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              ElevatedButton.icon(
                onPressed: _showAddCodeDialog,
                icon: const Icon(Icons.add),
                label: Text(tr('New Code')),
              ),
            ],
          ),
          const SizedBox(height: 16),

          FutureBuilder<List<AccessCodeItem>>(
            future: _codesFuture,
            builder: (context, snapshot) {
              final codes = snapshot.data ?? const <AccessCodeItem>[];
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (codes.isEmpty) {
                return SectionCard(
                  child: Text(
                    tr('No custom access codes created yet. Default codes: Guest (1234), Organizer (9001).'),
                  ),
                );
              }
              return Column(
                children: [
                  for (final item in codes) ...[
                    SectionCard(
                      child: ListTile(
                        leading: const Icon(
                          Icons.vpn_key,
                          color: WeddingColors.rose,
                        ),
                        title: Text(
                          trArgs('Code: {0}', [item.code]),
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 18,
                          ),
                        ),
                        subtitle: Text('${item.label} (${item.role})'),
                        trailing: IconButton(
                          icon: const Icon(
                            Icons.delete,
                            color: WeddingColors.red,
                          ),
                          onPressed: () async {
                            await ApiService.instance.deleteAccessCode(item.id);
                            _reload();
                          },
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

// -----------------------------------------------------------------------------
// 6. CAROUSEL MANAGER PANEL
// -----------------------------------------------------------------------------

class _CarouselManagerPanel extends StatefulWidget {
  const _CarouselManagerPanel();

  @override
  State<_CarouselManagerPanel> createState() => _CarouselManagerPanelState();
}

class _CarouselManagerPanelState extends State<_CarouselManagerPanel> {
  final _picker = ImagePicker();
  final _captionController = TextEditingController();

  late Future<List<CarouselSlide>> _slidesFuture;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() => _slidesFuture = ApiService.instance.fetchCarouselSlides());
  }

  Future<void> _addSlide() async {
    final picked = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 1920,
      imageQuality: 85,
    );
    if (picked == null) return;

    setState(() => _busy = true);
    final url = await ApiService.instance.uploadMedia(picked.path);
    if (url != null) {
      await ApiService.instance.createCarouselSlide(
        imageUrl: url,
        caption: _captionController.text.trim(),
      );
      _captionController.clear();
      _reload();
    }
    setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: SectionCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SectionTitle(
              title: tr('Home Hero Carousel'),
              subtitle: tr('Upload and manage home screen slides.'),
            ),
            const SizedBox(height: 12),

            TextField(
              controller: _captionController,
              decoration: InputDecoration(
                labelText: tr('Caption (optional)'),
              ),
            ),
            const SizedBox(height: 12),

            ElevatedButton.icon(
              onPressed: _busy ? null : _addSlide,
              icon: _busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.add_photo_alternate),
              label: Text(_busy ? tr('Uploading...') : tr('Pick & Upload Image')),
            ),
            const SizedBox(height: 16),

            FutureBuilder<List<CarouselSlide>>(
              future: _slidesFuture,
              builder: (context, snapshot) {
                final slides = snapshot.data ?? const <CarouselSlide>[];
                if (slides.isEmpty) {
                  return Text(tr('No carousel slides yet.'));
                }
                return Column(
                  children: [
                    for (final slide in slides)
                      ListTile(
                        leading: ClipRRect(
                          borderRadius: BorderRadius.circular(6),
                          child: MediaImage(
                            source: slide.imageUrl,
                            width: 50,
                            height: 40,
                          ),
                        ),
                        title: Text(
                          slide.caption.isEmpty ? tr('Slide') : slide.caption,
                        ),
                        trailing: IconButton(
                          icon: const Icon(
                            Icons.delete,
                            color: WeddingColors.red,
                          ),
                          onPressed: () async {
                            await ApiService.instance.deleteCarouselSlide(
                              slide.id,
                            );
                            _reload();
                          },
                        ),
                      ),
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

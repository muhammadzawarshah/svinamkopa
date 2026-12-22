import 'package:flutter/material.dart';

import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/app_components.dart';
import '../widgets/paper_background.dart';
import '../widgets/wedding_sections.dart';
import '../l10n/i18n.dart';

/// Couple & family on its own page.
///
/// The same [WeddingFamilySection] the front page draws, so the groups are the
/// couple, their pets, then each side — in that order, under the headings the
/// website uses — rather than one heading per raw `side` string, which listed
/// "Bride's Family" and "Brides family" as two different families.
class FamilyScreen extends StatefulWidget {
  const FamilyScreen({super.key});

  @override
  State<FamilyScreen> createState() => _FamilyScreenState();
}

class _FamilyScreenState extends State<FamilyScreen> {
  late final Future<List<FamilyMember>> _familyFuture = ApiService.instance
      .fetchFamily();
  late final Future<WeddingOverview> _overviewFuture = ApiService.instance
      .fetchOverview();

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(tr('Couple & family'))),
        body: SafeArea(
          top: false,
          child: Column(
            children: [
              const OfflineBanner(),
              Expanded(
                child: FutureBuilder<List<FamilyMember>>(
                  future: _familyFuture,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting) {
                      return const Center(
                        child: CircularProgressIndicator(
                          color: WeddingColors.rose,
                        ),
                      );
                    }
                    final members = snapshot.data ?? const <FamilyMember>[];
                    if (members.isEmpty) {
                      return WeddingEmptyState(
                        title: tr('The people we love'),
                        emoji: '💞',
                        message:
                            tr('The hosts have not added their family yet. Their introductions will appear here.'),
                        icon: Icons.favorite_border_rounded,
                      );
                    }
                    return FutureBuilder<WeddingOverview>(
                      future: _overviewFuture,
                      builder: (context, overviewSnapshot) {
                        return ListView(
                          children: [
                            WeddingFamilySection(
                              members: members,
                              overview:
                                  overviewSnapshot.data ??
                                  WeddingOverview.fallback,
                            ),
                          ],
                        );
                      },
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

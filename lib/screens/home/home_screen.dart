import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/app_provider.dart';
import '../add_item/add_item_screen.dart';
import '../search/search_screen.dart';
import 'widgets/home_ad_banner.dart';
import 'widgets/item_list.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _adBannerKey = GlobalKey<HomeAdBannerState>();
  int? _selectedLocationId;
  int? _selectedCategoryId;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('物品管家'),
      ),
      body: Consumer<AppProvider>(
        builder: (context, provider, child) {
          if (provider.isLoading) {
            return const Center(child: CircularProgressIndicator());
          }

          final filteredItems = provider.items.where((item) {
            if (_selectedLocationId != null &&
                item.locationId != _selectedLocationId) {
              return false;
            }
            if (_selectedCategoryId != null &&
                item.categoryId != _selectedCategoryId) {
              return false;
            }
            return true;
          }).toList();

          return RefreshIndicator(
            onRefresh: () async {
              final adRefresh = _adBannerKey.currentState?.refresh();
              if (adRefresh != null) unawaited(adRefresh);
              await provider.loadAllData();
            },
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildSearchBar(),
                  const SizedBox(height: 12),
                  HomeAdBanner(key: _adBannerKey, carousel: true),
                  const SizedBox(height: 10),
                  _buildSectionTitle('按位置查找'),
                  _buildLocationChips(provider),
                  const SizedBox(height: 10),
                  _buildSectionTitle('分类筛选'),
                  _buildCategoryChips(provider),
                  const SizedBox(height: 14),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        '最近物品',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF1F1F1F),
                        ),
                      ),
                      TextButton(
                        onPressed: () => _openSearch(autofocus: false),
                        style: TextButton.styleFrom(
                          padding: const EdgeInsets.symmetric(horizontal: 6),
                          minimumSize: Size.zero,
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        child: const Text(
                          '查看全部',
                          style:
                              TextStyle(fontSize: 14, color: Color(0xFF1976D2)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  ItemList(items: filteredItems, limit: 10),
                ],
              ),
            ),
          );
        },
      ),
      floatingActionButton: SizedBox(
        width: 56,
        height: 56,
        child: FloatingActionButton(
          onPressed: () {
            Navigator.push(
              context,
              MaterialPageRoute(
                builder: (context) => const AddItemScreen(),
              ),
            ).then((_) {
              context.read<AppProvider>().loadAllData();
            });
          },
          tooltip: '添加物品',
          backgroundColor: const Color(0xFFD3E3FD),
          foregroundColor: const Color(0xFF1F1F1F),
          elevation: 3,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
          ),
          child: const Icon(Icons.add, size: 26),
        ),
      ),
    );
  }

  Widget _buildSearchBar() {
    return InkWell(
      onTap: _openSearch,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: const Color(0xFF9E9E9E), width: 1),
        ),
        child: const Row(
          children: [
            Icon(Icons.search, size: 22, color: Color(0xFF757575)),
            SizedBox(width: 8),
            Text(
              '搜索物品名称...',
              style: TextStyle(fontSize: 14, color: Color(0xFF757575)),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionTitle(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 7),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w600,
          color: Color(0xFF374151),
        ),
      ),
    );
  }

  Widget _buildChip(String label, bool active, VoidCallback onTap) {
    return Padding(
      padding: const EdgeInsets.only(right: 7),
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: active ? const Color(0xFF1976D2) : Colors.white,
            borderRadius: BorderRadius.circular(7),
            border: Border.all(
              color: active ? const Color(0xFF1976D2) : const Color(0xFFE8EDF3),
              width: 1,
            ),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              color: active ? Colors.white : const Color(0xFF4B5563),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLocationChips(AppProvider provider) {
    return SizedBox(
      height: 40,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        itemCount: provider.locations.length + 1,
        itemBuilder: (context, index) {
          if (index == 0) {
            return _buildChip('全部', _selectedLocationId == null, () {
              setState(() => _selectedLocationId = null);
            });
          }
          final location = provider.locations[index - 1];
          return _buildChip(
            location.name,
            _selectedLocationId == location.id,
            () {
              setState(() {
                _selectedLocationId =
                    _selectedLocationId == location.id ? null : location.id;
              });
            },
          );
        },
      ),
    );
  }

  Widget _buildCategoryChips(AppProvider provider) {
    return SizedBox(
      height: 40,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        itemCount: provider.categories.length + 1,
        itemBuilder: (context, index) {
          if (index == 0) {
            return _buildChip('全部', _selectedCategoryId == null, () {
              setState(() => _selectedCategoryId = null);
            });
          }
          final category = provider.categories[index - 1];
          final label = category.icon.isEmpty
              ? category.name
              : '${category.icon} ${category.name}';
          return _buildChip(
            label,
            _selectedCategoryId == category.id,
            () {
              setState(() {
                _selectedCategoryId =
                    _selectedCategoryId == category.id ? null : category.id;
              });
            },
          );
        },
      ),
    );
  }

  Future<void> _openSearch({bool autofocus = true}) async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => SearchScreen(autofocus: autofocus),
      ),
    );
    if (mounted) await context.read<AppProvider>().loadAllData();
  }
}

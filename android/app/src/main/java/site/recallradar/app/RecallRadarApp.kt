package site.recallradar.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import site.recallradar.app.data.MetaResponse
import site.recallradar.app.ui.AboutScreen
import site.recallradar.app.ui.AssistantSheet
import site.recallradar.app.ui.CategorySheet
import site.recallradar.app.ui.CheckScreen
import site.recallradar.app.ui.CheckViewModel
import site.recallradar.app.ui.CommunityScreen
import site.recallradar.app.ui.FreshnessState
import site.recallradar.app.ui.NotificationsSheet
import site.recallradar.app.ui.ProfileScreen
import site.recallradar.app.ui.SearchSheet
import site.recallradar.app.ui.SettingsSheet
import site.recallradar.app.ui.SourcesScreen
import site.recallradar.app.ui.WarningSheet
import site.recallradar.app.ui.WebButton
import site.recallradar.app.ui.WebButtonStyle
import site.recallradar.app.ui.WebDivider
import site.recallradar.app.ui.WebIcon
import site.recallradar.app.ui.WebIconButton
import site.recallradar.app.ui.freshnessSummary
import site.recallradar.app.ui.textSizeScale
import site.recallradar.app.ui.theme.RadarColors

private enum class RadarTab(val label: String, val icon: WebIcon) {
    SCAN("Scan", WebIcon.Scan),
    COMMUNITY("Community", WebIcon.Users),
    PROFILE("Profile", WebIcon.User),
}

@Composable
fun RecallRadarApp() {
    val vm: CheckViewModel = viewModel()
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    var showAssistant by rememberSaveable { mutableStateOf(false) }
    var showNotifications by rememberSaveable { mutableStateOf(false) }
    var showSettings by rememberSaveable { mutableStateOf(false) }
    var showAbout by rememberSaveable { mutableStateOf(false) }
    var showSources by rememberSaveable { mutableStateOf(false) }
    val hasAlerts = vm.saved.any {
        it.verdict == site.recallradar.app.data.VerdictLevel.RED ||
            it.verdict == site.recallradar.app.data.VerdictLevel.AMBER
    }

    BackHandler(enabled = showAbout) { showAbout = false }
    BackHandler(enabled = showSources && !showAbout) { showSources = false }
    BackHandler(enabled = showSettings && !showAbout && !showSources) { showSettings = false }
    BackHandler(enabled = showAssistant && !showAbout && !showSettings && !showSources) {
        showAssistant = false
    }
    BackHandler(enabled = showNotifications && !showAbout && !showSettings && !showAssistant && !showSources) {
        showNotifications = false
    }
    BackHandler(enabled = vm.searchSheetVisible && !showAbout) { vm.closeSearchSheet() }
    BackHandler(enabled = vm.categorySheetCategory != null && !showAbout) { vm.closeCategorySheet() }
    BackHandler(enabled = vm.warningSheetVisible && !showAbout) { vm.closeWarningSheet() }

    LaunchedEffect(Unit) {
        vm.loadMeta()
    }

    val baseDensity = LocalDensity.current
    val appFontScale = textSizeScale(vm.textSize, vm.easyRead)

    CompositionLocalProvider(
        LocalDensity provides Density(baseDensity.density, baseDensity.fontScale * appFontScale),
    ) {
    Box(modifier = Modifier.fillMaxSize().background(RadarColors.Paper)) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding(),
        ) {
            RadarHeader(
                meta = vm.ui.meta,
                hasAlerts = hasAlerts,
                onInfo = { showAbout = true },
                onAssistant = {
                    showNotifications = false
                    showSettings = false
                    showAssistant = true
                },
                onNotifications = {
                    showAssistant = false
                    showSettings = false
                    showNotifications = true
                },
                onSettings = {
                    showAssistant = false
                    showNotifications = false
                    showSettings = true
                },
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
            ) {
                when (RadarTab.entries[selectedTab]) {
                    RadarTab.SCAN -> CheckScreen(vm)
                    RadarTab.COMMUNITY -> CommunityScreen(
                        vm = vm,
                        onScanProduct = { selectedTab = RadarTab.SCAN.ordinal },
                        onCheckProduct = { name ->
                            selectedTab = RadarTab.SCAN.ordinal
                            vm.checkProductName(name)
                        },
                        onHelp = { showAbout = true },
                    )
                    RadarTab.PROFILE -> ProfileScreen(
                        vm = vm,
                        onOpenAbout = { showAbout = true },
                        onOpenSources = { showSources = true },
                    )
                }
            }
            RadarBottomNav(
                selected = selectedTab,
                onSelect = { selectedTab = it },
            )
        }

        if (showAssistant) {
            val scrimInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(RadarColors.Scrim)
                    .clickable(
                        interactionSource = scrimInteraction,
                        indication = null,
                        onClick = { showAssistant = false },
                    ),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth(),
            ) {
                AssistantSheet(vm = vm, onClose = { showAssistant = false })
            }
        }

        if (showNotifications) {
            val scrimInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(RadarColors.Scrim)
                    .clickable(
                        interactionSource = scrimInteraction,
                        indication = null,
                        onClick = { showNotifications = false },
                    ),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth(),
            ) {
                NotificationsSheet(
                    saved = vm.saved,
                    onClose = { showNotifications = false },
                )
            }
        }

        if (showSettings) {
            val scrimInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(RadarColors.Scrim)
                    .clickable(
                        interactionSource = scrimInteraction,
                        indication = null,
                        onClick = { showSettings = false },
                    ),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth(),
            ) {
                SettingsSheet(
                    vm = vm,
                    onClose = { showSettings = false },
                    onOpenProfile = { selectedTab = RadarTab.PROFILE.ordinal },
                    onOpenAbout = { showAbout = true },
                )
            }
        }

        vm.categorySheetCategory?.let { category ->
            val scrimInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(RadarColors.Scrim)
                    .clickable(
                        interactionSource = scrimInteraction,
                        indication = null,
                        onClick = { vm.closeCategorySheet() },
                    ),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth(),
            ) {
                CategorySheet(
                    category = category,
                    recalls = vm.categorySheetRecalls,
                    loading = vm.categorySheetLoading,
                    error = vm.categorySheetError,
                    onClose = { vm.closeCategorySheet() },
                    onRetry = { vm.retryCategorySheet() },
                    onSeeAll = { vm.openSearchSheet("") },
                    onShowAllCategories = { vm.clearCategoryFilter() },
                    onSelectRecord = { record -> vm.useRecallRecord(record) },
                )
            }
        }

        if (vm.searchSheetVisible) {
            val scrimInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(RadarColors.Scrim)
                    .clickable(
                        interactionSource = scrimInteraction,
                        indication = null,
                        onClick = { vm.closeSearchSheet() },
                    ),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth(),
            ) {
                SearchSheet(
                    vm = vm,
                    onClose = { vm.closeSearchSheet() },
                    onSelectRecord = { record -> vm.useRecallRecord(record) },
                )
            }
        }

        if (vm.warningSheetVisible) {
            val scrimInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(RadarColors.Scrim)
                    .clickable(
                        interactionSource = scrimInteraction,
                        indication = null,
                        onClick = { vm.closeWarningSheet() },
                    ),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth(),
            ) {
                WarningSheet(vm = vm, onClose = { vm.closeWarningSheet() })
            }
        }

        if (showSources) {
            Surface(
                modifier = Modifier.fillMaxSize(),
                color = RadarColors.Paper,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(RadarColors.Paper)
                        .statusBarsPadding()
                        .navigationBarsPadding(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        androidx.compose.foundation.Image(
                            painter = painterResource(R.drawable.web_logo),
                            contentDescription = null,
                            modifier = Modifier.height(32.dp),
                            contentScale = ContentScale.Fit,
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "RecallRadar",
                            style = MaterialTheme.typography.titleLarge.copy(
                                fontSize = 19.sp,
                                lineHeight = 24.sp,
                                fontWeight = FontWeight.SemiBold,
                                letterSpacing = (-0.3).sp,
                            ),
                            color = RadarColors.Ink,
                            modifier = Modifier.weight(1f),
                        )
                        WebButton(
                            text = "Back",
                            onClick = { showSources = false },
                            style = WebButtonStyle.QUIET,
                        )
                    }
                    WebDivider()
                    Box(modifier = Modifier.fillMaxWidth().weight(1f)) {
                        SourcesScreen(vm)
                    }
                }
            }
        }

        if (showAbout) {
            Surface(
                modifier = Modifier.fillMaxSize(),
                color = RadarColors.Paper,
            ) {
                AboutScreen(onBack = { showAbout = false })
            }
        }
    }
    }
}

@Composable
private fun RadarHeader(
    meta: MetaResponse?,
    hasAlerts: Boolean,
    onInfo: () -> Unit,
    onAssistant: () -> Unit,
    onNotifications: () -> Unit,
    onSettings: () -> Unit,
) {
    val nowSeconds = remember(meta) { System.currentTimeMillis() / 1000 }
    val freshness = remember(meta, nowSeconds) { freshnessSummary(meta, nowSeconds) }
    Column(modifier = Modifier.fillMaxWidth().background(RadarColors.Paper)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    androidx.compose.foundation.Image(
                        painter = painterResource(R.drawable.web_logo),
                        contentDescription = null,
                        modifier = Modifier.height(32.dp),
                        contentScale = ContentScale.Fit,
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = "RecallRadar",
                        style = MaterialTheme.typography.titleLarge.copy(
                            fontSize = 19.sp,
                            lineHeight = 24.sp,
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = (-0.3).sp,
                        ),
                        color = RadarColors.Ink,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
                Row(
                    modifier = Modifier.padding(top = 1.dp),
                    verticalAlignment = Alignment.Top,
                ) {
                    Box(
                        modifier = Modifier
                            .padding(top = 6.dp)
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(RadarColors.Green500),
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = freshness.text,
                        style = MaterialTheme.typography.bodySmall.copy(
                            fontWeight = FontWeight.Medium,
                            lineHeight = 16.sp,
                        ),
                        color = freshnessColor(freshness.state),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(0.dp),
            ) {
                WebIconButton(
                    onClick = onInfo,
                    icon = WebIcon.Info,
                    contentDescription = "About, privacy and terms",
                    size = 40.dp,
                    iconSize = 22.dp,
                )
                WebIconButton(
                    onClick = onAssistant,
                    icon = WebIcon.Sparkle,
                    contentDescription = "Ask RecallRadar",
                    size = 40.dp,
                    iconSize = 22.dp,
                )
                Box(contentAlignment = Alignment.TopEnd) {
                    WebIconButton(
                        onClick = onNotifications,
                        icon = WebIcon.Bell,
                        contentDescription = "Notifications",
                        size = 40.dp,
                        iconSize = 22.dp,
                    )
                    if (hasAlerts) {
                        Box(
                            modifier = Modifier
                                .padding(top = 6.dp, end = 8.dp)
                                .size(8.dp)
                                .clip(CircleShape)
                                .background(RadarColors.Danger)
                                .border(2.dp, RadarColors.Paper, CircleShape),
                        )
                    }
                }
                WebIconButton(
                    onClick = onSettings,
                    icon = WebIcon.Settings,
                    contentDescription = "Profile and settings",
                    size = 40.dp,
                    iconSize = 22.dp,
                )
            }
        }
        WebDivider()
    }
}

private fun freshnessColor(state: FreshnessState): Color = when (state) {
    FreshnessState.FRESH -> RadarColors.Green700
    FreshnessState.AGING -> RadarColors.Warn
    FreshnessState.STALE -> RadarColors.Danger
    FreshnessState.DEMO, FreshnessState.UNKNOWN -> RadarColors.Ink3
}

@Composable
private fun RadarBottomNav(selected: Int, onSelect: (Int) -> Unit) {
    Surface(color = RadarColors.Surface) {
        Column(modifier = Modifier.fillMaxWidth().background(RadarColors.Surface)) {
            WebDivider()
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceAround,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                RadarTab.entries.forEachIndexed { index, tab ->
                    val active = selected == index
                    val interaction = remember { MutableInteractionSource() }
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 56.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable(
                                interactionSource = interaction,
                                indication = null,
                                onClick = { onSelect(index) },
                            )
                            .padding(4.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Box(
                            modifier = Modifier.size(width = 48.dp, height = 30.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            WebIcon(
                                icon = tab.icon,
                                contentDescription = tab.label,
                                tint = if (active) RadarColors.Green700 else RadarColors.Ink3,
                                size = 24.dp,
                            )
                        }
                        Text(
                            text = tab.label,
                            style = MaterialTheme.typography.bodySmall.copy(
                                fontSize = 12.sp,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                            ),
                            color = if (active) RadarColors.Green700 else RadarColors.Ink3,
                        )
                    }
                }
            }
        }
    }
}

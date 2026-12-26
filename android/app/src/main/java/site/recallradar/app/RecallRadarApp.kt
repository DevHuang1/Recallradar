package site.recallradar.app

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Bookmarks
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import site.recallradar.app.ui.AssistantScreen
import site.recallradar.app.ui.CheckScreen
import site.recallradar.app.ui.CheckViewModel
import site.recallradar.app.ui.SavedScreen
import site.recallradar.app.ui.SourcesScreen

private enum class RadarTab(val label: String) {
    CHECK("Check"),
    ASSISTANT("Ask"),
    SOURCES("Sources"),
    SAVED("Saved"),
}

@Composable
fun RecallRadarApp() {
    val vm: CheckViewModel = viewModel()
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                RadarTab.entries.forEachIndexed { index, tab ->
                    val icon = when (tab) {
                        RadarTab.CHECK -> Icons.Outlined.Search
                        RadarTab.ASSISTANT -> Icons.Outlined.Forum
                        RadarTab.SOURCES -> Icons.Outlined.Public
                        RadarTab.SAVED -> Icons.Outlined.Bookmarks
                    }
                    NavigationBarItem(
                        selected = selectedTab == index,
                        onClick = { selectedTab = index },
                        icon = { Icon(imageVector = icon, contentDescription = tab.label) },
                        label = { Text(tab.label) },
                    )
                }
            }
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            when (selectedTab) {
                0 -> CheckScreen(vm)
                1 -> AssistantScreen(vm)
                2 -> SourcesScreen(vm)
                else -> SavedScreen(vm)
            }
        }
    }
}

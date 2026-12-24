package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.ui.components.AppBottomNavigationBar
import com.example.ui.components.AppTopHeader
import com.example.ui.screens.AddEditGoalDialog
import com.example.ui.screens.AddEditTransactionDialog
import com.example.ui.screens.AddGoalDialog
import com.example.ui.screens.AICoachScreen
import com.example.ui.screens.ConnectedAccountsScreen
import com.example.ui.screens.HomeScreen
import com.example.ui.screens.ImportedTransactionsReviewScreen
import com.example.ui.screens.LearnScreen
import com.example.ui.screens.OnboardingScreen
import com.example.ui.screens.ProfileScreen
import com.example.ui.screens.SubscriptionScreen
import com.example.ui.screens.ToolsScreen
import android.content.Intent
import com.example.ui.screens.TransactionsBudgetScreen
import com.example.ui.screens.UpiCheckoutScreen
import com.example.ui.screens.EducationFinanceScreen
import com.example.ui.screens.FinancialHealthScreen
import com.example.ui.screens.NetWorthScreen
import com.example.ui.screens.PredictiveSpendingScreen
import com.example.ui.screens.ReceiptScannerScreen
import com.example.ui.screens.MonthlyBudgetOverviewScreen
import com.example.ui.screens.SplitExpensesScreen
import com.example.ui.screens.SubscriptionManagerScreen
import androidx.compose.runtime.key
import com.example.ui.screens.auth.AuthWelcomeScreen
import com.example.ui.theme.BindoraTheme
import com.example.ui.viewmodel.FinanceViewModel
import com.example.ui.viewmodel.MainScreen
import com.example.ui.viewmodel.RoadmapViewModel
import com.example.data.model.AnalyticsPeriod
import com.example.data.model.ExpenseAnalytics
import com.example.data.model.FinancialHealthEngine
import com.example.data.model.NetWorthCalculator
import com.example.data.model.SmartExpenseIntelligence
import com.example.data.model.SubscriptionAnalytics
import androidx.compose.runtime.LaunchedEffect

class MainActivity : ComponentActivity() {

    private val viewModel: FinanceViewModel by viewModels()
    private val roadmapViewModel: RoadmapViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Configure Firebase App Check with launch intent before any UI, ViewModel, or Firebase call
        configureAppCheck(this, intent)
        enableEdgeToEdge()

        setContent {
            BindoraTheme {
                MainAppContainer(viewModel = viewModel, roadmapViewModel = roadmapViewModel)
            }
        }
    }
}

@Composable
fun MainAppContainer(
    viewModel: FinanceViewModel,
    roadmapViewModel: RoadmapViewModel,
) {
    val activeScreen by viewModel.activeScreen.collectAsState()
    val profile by viewModel.userProfile.collectAsState()
    val transactions by viewModel.transactions.collectAsState()
    val goals by viewModel.savingsGoals.collectAsState()
    val monthlyBudget by viewModel.monthlyBudget.collectAsState()
    val subscriptions by roadmapViewModel.subscriptions.collectAsState()
    val nwAccounts by roadmapViewModel.netWorthAccounts.collectAsState()
    val eduFees by roadmapViewModel.educationFees.collectAsState()

    // Keep AI Coach grounded with live extended snapshot summaries
    LaunchedEffect(transactions, goals, monthlyBudget, subscriptions, nwAccounts, eduFees) {
        val monthTxs = ExpenseAnalytics.filterByPeriod(transactions, AnalyticsPeriod.THIS_MONTH)
        val nw = NetWorthCalculator.summarize(nwAccounts)
        val nwRatio = SmartExpenseIntelligence.computeNeedsWants(monthTxs)
        val subSum = SubscriptionAnalytics.summarize(subscriptions)
        val monthSnap = ExpenseAnalytics.computeSnapshot(transactions, monthlyBudget, AnalyticsPeriod.THIS_MONTH)
        val health = FinancialHealthEngine.evaluate(monthSnap, nwRatio, goals, nw)
        val unpaidFees = eduFees.filter { !it.isPaid }.sumOf { it.amount }
        viewModel.updateExtendedAiSnapshot(
            needsVsWantsSummary = "Needs ${nwRatio.needsPercent.toInt()}% (₹${nwRatio.needsAmount.toInt()}), Wants ${nwRatio.wantsPercent.toInt()}% (₹${nwRatio.wantsAmount.toInt()})",
            activeSubsSummary = "${subSum.activeCount} active (~₹${subSum.monthlyTotal.toInt()}/mo, ${subSum.dueWithin7Days.size} due in 7d)",
            netWorthSummary = "₹${nw.netWorth.toInt()} (Assets ₹${nw.totalAssets.toInt()}, Liabilities ₹${nw.totalLiabilities.toInt()})",
            healthScoreSummary = "${health.overallScore}/100 (${health.gradeLabel})",
            upcomingFeesSummary = if (unpaidFees > 0) "₹${unpaidFees.toInt()} pending college fees" else "No pending fees"
        )
    }

    val showTransactionDialog by viewModel.showAddTransactionDialog.collectAsState()
    val transactionDialogDefaultIsIncome by viewModel.transactionDialogDefaultIsIncome.collectAsState()
    val transactionToEdit by viewModel.transactionToEdit.collectAsState()
    val showGoalDialog by viewModel.showAddGoalDialog.collectAsState()
    val goalToEdit by viewModel.goalToEdit.collectAsState()

    val currentSession by viewModel.currentSession.collectAsState()
    val isAuthScreen = activeScreen == MainScreen.AUTH_WELCOME ||
            activeScreen == MainScreen.ONBOARDING

    val isDetailScreen = activeScreen == MainScreen.PROFILE ||
            activeScreen == MainScreen.CONNECTED_ACCOUNTS ||
            activeScreen == MainScreen.IMPORTED_TRANSACTIONS ||
            activeScreen == MainScreen.SUBSCRIPTION ||
            activeScreen == MainScreen.UPI_CHECKOUT ||
            activeScreen == MainScreen.SUBSCRIPTION_MANAGER ||
            activeScreen == MainScreen.NET_WORTH ||
            activeScreen == MainScreen.PREDICTIVE_SPENDING ||
            activeScreen == MainScreen.RECEIPT_SCANNER ||
            activeScreen == MainScreen.FINANCIAL_HEALTH ||
            activeScreen == MainScreen.SPLIT_EXPENSES ||
            activeScreen == MainScreen.EDUCATION_FINANCE ||
            activeScreen == MainScreen.MONTHLY_BUDGET_OVERVIEW

    // Android back navigation handling
    BackHandler(enabled = activeScreen != MainScreen.HOME && activeScreen != MainScreen.AUTH_WELCOME) {
        viewModel.handleBack()
    }

    Scaffold(
        modifier = Modifier.fillMaxSize(),
        topBar = {
            if (!isAuthScreen && !isDetailScreen) {
                AppTopHeader(
                    studentName = profile?.name ?: "Student",
                    college = profile?.college ?: "College Campus",
                    isHosteller = profile?.isHosteller ?: true,
                    onProfileClick = { viewModel.navigateTo(MainScreen.PROFILE) }
                )
            }
        },
        bottomBar = {
            if (!isAuthScreen && !isDetailScreen) {
                AppBottomNavigationBar(
                    currentScreen = activeScreen,
                    onScreenSelected = { screen -> viewModel.navigateTo(screen) }
                )
            }
        }
    ) { innerPadding ->
        key(currentSession?.uid ?: "signed_out") {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .consumeWindowInsets(innerPadding)
                    .imePadding(),
                contentAlignment = Alignment.TopCenter
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .widthIn(max = 640.dp)
                ) {
                    when (activeScreen) {
                    MainScreen.AUTH_WELCOME -> AuthWelcomeScreen(viewModel = viewModel)
                    MainScreen.ONBOARDING -> OnboardingScreen(viewModel = viewModel)
                    MainScreen.HOME -> HomeScreen(viewModel = viewModel, roadmapViewModel = roadmapViewModel)
                MainScreen.TRANSACTIONS_BUDGET -> TransactionsBudgetScreen(viewModel = viewModel)
                MainScreen.LEARN -> LearnScreen(viewModel = viewModel, roadmapViewModel = roadmapViewModel)
                MainScreen.AI_COACH -> AICoachScreen(viewModel = viewModel)
                MainScreen.TOOLS_SIM -> ToolsScreen(viewModel = viewModel)
                MainScreen.PROFILE -> ProfileScreen(viewModel = viewModel)
                MainScreen.CONNECTED_ACCOUNTS -> ConnectedAccountsScreen(viewModel = viewModel)
                MainScreen.IMPORTED_TRANSACTIONS -> ImportedTransactionsReviewScreen(viewModel = viewModel)
                MainScreen.SUBSCRIPTION -> SubscriptionScreen(viewModel = viewModel)
                MainScreen.UPI_CHECKOUT -> UpiCheckoutScreen(viewModel = viewModel)
                MainScreen.SUBSCRIPTION_MANAGER -> SubscriptionManagerScreen(
                    roadmapViewModel = roadmapViewModel,
                    onBack = { viewModel.handleBack() }
                )
                MainScreen.NET_WORTH -> NetWorthScreen(
                    roadmapViewModel = roadmapViewModel,
                    onBack = { viewModel.handleBack() }
                )
                MainScreen.PREDICTIVE_SPENDING -> PredictiveSpendingScreen(
                    financeViewModel = viewModel,
                    roadmapViewModel = roadmapViewModel,
                    onOpenSubscriptions = { viewModel.navigateTo(MainScreen.SUBSCRIPTION_MANAGER) },
                    onBack = { viewModel.handleBack() }
                )
                MainScreen.RECEIPT_SCANNER -> ReceiptScannerScreen(
                    roadmapViewModel = roadmapViewModel,
                    onViewExpenses = {
                        viewModel.setTransactionsTab(0)
                        viewModel.navigateTo(MainScreen.TRANSACTIONS_BUDGET)
                    },
                    onBack = { viewModel.handleBack() }
                )
                MainScreen.FINANCIAL_HEALTH -> FinancialHealthScreen(
                    financeViewModel = viewModel,
                    roadmapViewModel = roadmapViewModel,
                    onAskAi = { prompt ->
                        viewModel.navigateTo(MainScreen.AI_COACH)
                        viewModel.sendMessageToAICoach(prompt)
                    },
                    onBack = { viewModel.handleBack() }
                )
                MainScreen.SPLIT_EXPENSES -> SplitExpensesScreen(
                    roadmapViewModel = roadmapViewModel,
                    onBack = { viewModel.handleBack() }
                )
                MainScreen.EDUCATION_FINANCE -> EducationFinanceScreen(
                    roadmapViewModel = roadmapViewModel,
                    onOpenLoanCalculator = { viewModel.navigateToToolsLoanCalculator() },
                    onBack = { viewModel.handleBack() }
                )
                        MainScreen.MONTHLY_BUDGET_OVERVIEW -> MonthlyBudgetOverviewScreen(
                            viewModel = viewModel,
                            onBack = { viewModel.handleBack() }
                        )
                    }
                }
            }
        }
    }

    // Global Add / Edit Transaction Modal
    if (showTransactionDialog) {
        AddEditTransactionDialog(
            transactionToEdit = transactionToEdit,
            defaultIsIncome = transactionDialogDefaultIsIncome,
            onDismiss = { viewModel.dismissTransactionDialog() },
            onSave = { title, amount, isIncome, category, notes, paymentMode, editId ->
                viewModel.saveTransaction(title, amount, isIncome, category, notes, paymentMode, editId)
            },
            onDelete = { tx ->
                viewModel.deleteTransaction(tx)
            }
        )
    }

    // Global Add / Edit Savings Goal Modal
    if (showGoalDialog) {
        AddEditGoalDialog(
            goalToEdit = goalToEdit,
            onDismiss = { viewModel.dismissGoalDialog() },
            onSave = { title, targetAmount, category, targetDays, initialDeposit, editId ->
                if (editId != null && editId > 0) {
                    viewModel.updateSavingsGoal(editId, title, targetAmount, category, targetDays)
                } else {
                    viewModel.createSavingsGoal(title, targetAmount, category, targetDays, initialDeposit)
                }
            },
            onDelete = { goal ->
                viewModel.deleteSavingsGoal(goal)
            }
        )
    }
}

import { Ionicons } from "@expo/vector-icons";
import NetInfo from "@react-native-community/netinfo";
import { useMutation, useQuery } from "convex/react";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useState } from "react";
import {
	ActivityIndicator,
	Dimensions,
	ImageBackground,
	Platform,
	SafeAreaView,
	StyleSheet,
	Text,
	TouchableOpacity,
	View,
} from "react-native";
import DraggableFlatList, {
	RenderItemParams,
	ScaleDecorator,
} from "react-native-draggable-flatlist";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Toast from "react-native-toast-message";
import { TaskEditor } from "../components/TodoForm";
import { TaskCard } from "../components/TodoItem";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";
import { useTheme } from "../hooks/useTheme";

const { width } = Dimensions.get("window");

type TaskItem = {
	_id: Id<"todos">;
	title: string;
	description?: string;
	dueDate?: string;
	completed: boolean;
	order: number;
	createdAt: number;
};

export default function TaskListScreen() {
	const { theme, mode, toggleTheme } = useTheme();
	const taskList = useQuery(api.todos.list);
	const createTask = useMutation(api.todos.create);
	const updateTask = useMutation(api.todos.update);
	const deleteTask = useMutation(api.todos.remove);
	const reorderTasks = useMutation(api.todos.reorder);

	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
	const [formVisible, setFormVisible] = useState(false);
	const [editingItem, setEditingItem] = useState<TaskItem | null>(null);
	const [isConnected, setIsConnected] = useState(true);
	const [isOnline, setIsOnline] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [isRetrying, setIsRetrying] = useState(false);
	const [operationInProgress, setOperationInProgress] = useState(false);

	// Network monitoring
	useEffect(() => {
		const unsubscribe = NetInfo.addEventListener((state) => {
			const connected = state.isConnected ?? false;
			const online = state.isInternetReachable ?? true;

			setIsConnected(connected);
			setIsOnline(online);

			if (!connected) {
				Toast.show({
					type: "error",
					text1: "No Internet Connection",
					text2: "Please check your network settings",
					position: "top",
					visibilityTime: 3000,
				});
			} else if (connected && !online) {
				Toast.show({
					type: "info",
					text1: "Limited Connectivity",
					text2: "You may experience issues",
					position: "top",
					visibilityTime: 2000,
				});
			}
		});

		return () => unsubscribe();
	}, []);

	// Error handling for query failures
	useEffect(() => {
		if (taskList === undefined && !isRetrying) {
			const timer = setTimeout(() => {
				setError("Failed to load todos. Please try again.");
			}, 10000); // Show error after 10 seconds of loading

			return () => clearTimeout(timer);
		} else if (taskList !== undefined) {
			setError(null);
		}
	}, [taskList, isRetrying]);

	const filteredTasks = useMemo(() => {
		if (!taskList) return [];

		let filtered = taskList.filter((t) => {
			const matchesSearch =
				search === "" ||
				t.title.toLowerCase().includes(search.toLowerCase()) ||
				t.description?.toLowerCase().includes(search.toLowerCase());
			const matchesFilter =
				filter === "all" ||
				(filter === "active" && !t.completed) ||
				(filter === "completed" && t.completed);
			return matchesSearch && matchesFilter;
		});

		return filtered.sort((a, b) => b.order - a.order);
	}, [taskList, search, filter]);

	const stats = useMemo(() => {
		if (!taskList) return { total: 0, active: 0, completed: 0 };
		return {
			total: taskList.length,
			active: taskList.filter((t: TaskItem) => !t.completed).length,
			completed: taskList.filter((t: TaskItem) => t.completed).length,
		};
	}, [taskList]);

	const checkConnection = (): boolean => {
		if (!isConnected || !isOnline) {
			Toast.show({
				type: "error",
				text1: "No Internet Connection",
				text2: "Please check your network and try again",
				position: "top",
				visibilityTime: 3000,
			});
			return false;
		}
		return true;
	};

	const handleCreateTask = async (data: any) => {
		if (!checkConnection()) return;

		setOperationInProgress(true);
		try {
			await createTask(data);
			Toast.show({
				type: "success",
				text1: "Task Created",
				text2: "Your task has been added successfully",
				position: "top",
				visibilityTime: 2000,
			});
			setFormVisible(false);
		} catch (err) {
			console.error("Create task error:", err);
			Toast.show({
				type: "error",
				text1: "Failed to Create Task",
				text2:
					err instanceof Error ? err.message : "An unexpected error occurred",
				position: "top",
				visibilityTime: 4000,
			});
		} finally {
			setOperationInProgress(false);
		}
	};

	const handleUpdateTask = async (data: any) => {
		if (!checkConnection() || !editingItem) return;

		setOperationInProgress(true);
		try {
			await updateTask({ id: editingItem._id, ...data });
			Toast.show({
				type: "success",
				text1: "Todo Updated",
				text2: "Your changes have been saved",
				position: "top",
				visibilityTime: 2000,
			});
			setEditingItem(null);
			setFormVisible(false);
		} catch (err) {
			console.error("Update todo error:", err);
			Toast.show({
				type: "error",
				text1: "Failed to Update Todo",
				text2:
					err instanceof Error ? err.message : "An unexpected error occurred",
				position: "top",
				visibilityTime: 4000,
			});
		} finally {
			setOperationInProgress(false);
		}
	};

	const handleRemoveTask = async (id: Id<"todos">) => {
		if (!checkConnection()) return;

		try {
			await deleteTask({ id });
			Toast.show({
				type: "success",
				text1: "Task Deleted",
				text2: "The task has been removed",
				position: "top",
				visibilityTime: 2000,
			});
		} catch (err) {
			console.error("Delete todo error:", err);
			Toast.show({
				type: "error",
				text1: "Failed to Delete Todo",
				text2:
					err instanceof Error ? err.message : "An unexpected error occurred",
				position: "top",
				visibilityTime: 4000,
			});
		}
	};

	const handleClearCompleted = async () => {
		if (!taskList || !checkConnection()) return;

		const completedTasks = taskList.filter((t: TaskItem) => t.completed);
		if (completedTasks.length === 0) {
			Toast.show({
				type: "info",
				text1: "No Completed Todos",
				text2: "There are no completed todos to clear",
				position: "top",
				visibilityTime: 2000,
			});
			return;
		}

		setOperationInProgress(true);
		let successCount = 0;
		let failCount = 0;

		try {
			for (const task of completedTasks) {
				try {
					await deleteTask({ id: task._id });
					successCount++;
				} catch (err) {
					console.error(`Failed to delete task ${task._id}:`, err);
					failCount++;
				}
			}

			if (successCount > 0 && failCount === 0) {
				Toast.show({
					type: "success",
					text1: "Completed Todos Cleared",
					text2: `${successCount} todo(s) removed successfully`,
					position: "top",
					visibilityTime: 2000,
				});
			} else if (successCount > 0 && failCount > 0) {
				Toast.show({
					type: "info",
					text1: "Partially Cleared",
					text2: `${successCount} removed, ${failCount} failed`,
					position: "top",
					visibilityTime: 3000,
				});
			} else {
				Toast.show({
					type: "error",
					text1: "Failed to Clear Todos",
					text2: "Could not remove completed todos",
					position: "top",
					visibilityTime: 3000,
				});
			}
		} finally {
			setOperationInProgress(false);
		}
	};

	const handleDragEnd = async ({ data }: { data: TaskItem[] }) => {
		if (!checkConnection()) return;

		const updates = data.map((item, idx) => ({
			id: item._id,
			order: data.length - idx,
		}));

		try {
			await reorderTasks({ updates });
		} catch (err) {
			console.error("Reorder error:", err);
			Toast.show({
				type: "error",
				text1: "Failed to Reorder",
				text2: "Could not save the new order",
				position: "top",
				visibilityTime: 3000,
			});
		}
	};

	const handleRetry = () => {
		setIsRetrying(true);
		setError(null);

		// The query will automatically retry when the component re-renders
		setTimeout(() => {
			setIsRetrying(false);
		}, 2000);

		Toast.show({
			type: "info",
			text1: "Retrying...",
			text2: "Attempting to reconnect",
			position: "top",
			visibilityTime: 2000,
		});
	};

	const renderTaskItem = ({
		item,
		drag,
		isActive,
	}: RenderItemParams<TaskItem>) => (
		<ScaleDecorator>
			<TouchableOpacity
				onLongPress={drag}
				disabled={isActive || operationInProgress}
				style={{ opacity: isActive ? 0.7 : 1 }}
				activeOpacity={0.9}
			>
				<TaskCard
					id={item._id}
					title={item.title}
					description={item.description}
					dueDate={item.dueDate}
					completed={item.completed}
					onEdit={() => {
						setEditingItem(item);
						setFormVisible(true);
					}}
				/>
			</TouchableOpacity>
		</ScaleDecorator>
	);

	const gradientColors: readonly [string, string] =
		mode === "light"
			? ["rgba(55, 16, 189, 0.7)", "rgba(164, 35, 149, 0.7)"]
			: ["rgba(55, 16, 189, 0.9)", "rgba(164, 35, 149, 0.9)"];

	const bgImage =
		mode === "light"
			? "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&q=80"
			: "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=800&q=80";

	// Loading state
	if (taskList === undefined && !error) {
		return (
			<View
				style={[
					styles.loadingContainer,
					{ backgroundColor: mode === "light" ? "#E0E7FF" : "#1E293B" },
				]}
			>
				<ActivityIndicator size="large" color="#6366F1" />
				<Text
					style={[
						styles.loadingText,
						{ color: mode === "light" ? "#4338CA" : "#818CF8" },
					]}
				>
					Loading your todos...
				</Text>
			</View>
		);
	}

	// Error state
	if (error && taskList === undefined) {
		return (
			<View
				style={[
					styles.errorContainer,
					{ backgroundColor: mode === "light" ? "#E0E7FF" : "#1E293B" },
				]}
			>
				<Ionicons
					name="cloud-offline-outline"
					size={64}
					color={mode === "light" ? "#DC2626" : "#EF4444"}
				/>
				<Text
					style={[
						styles.errorTitle,
						{ color: mode === "light" ? "#1F2937" : "#F9FAFB" },
					]}
				>
					Connection Error
				</Text>
				<Text
					style={[
						styles.errorText,
						{ color: mode === "light" ? "#6B7280" : "#D1D5DB" },
					]}
				>
					{error}
				</Text>
				<TouchableOpacity
					style={[styles.retryButton, { backgroundColor: "#6366F1" }]}
					onPress={handleRetry}
					disabled={isRetrying}
				>
					{isRetrying ? (
						<ActivityIndicator color="#FFFFFF" />
					) : (
						<>
							<Ionicons name="refresh-outline" size={20} color="#FFFFFF" />
							<Text style={styles.retryButtonText}>Retry</Text>
						</>
					)}
				</TouchableOpacity>
			</View>
		);
	}

	return (
		<GestureHandlerRootView style={styles.root}>
			<View style={styles.container}>
				{/* Network status indicator */}
				{!isConnected && (
					<View style={styles.offlineBanner}>
						<Ionicons name="cloud-offline-outline" size={16} color="#FFFFFF" />
						<Text style={styles.offlineBannerText}>Offline Mode</Text>
					</View>
				)}

				<ImageBackground
					source={{ uri: bgImage }}
					style={styles.headerBg}
					resizeMode="cover"
				>
					<LinearGradient colors={gradientColors} style={styles.headerGradient}>
						<SafeAreaView style={styles.safeArea}>
							<View style={styles.headerWrapper}>
								<View
									style={[
										styles.header,
										Platform.OS === "android" && { marginTop: 40 },
									]}
								>
									<Text style={styles.title}>TODO</Text>
									<TouchableOpacity
										onPress={toggleTheme}
										style={styles.themeToggle}
									>
										<Ionicons
											name={mode === "light" ? "moon-outline" : "sunny-outline"}
											size={26}
											color="#FFFFFF"
										/>
									</TouchableOpacity>
								</View>

								<TouchableOpacity
									style={[
										styles.addButton,
										{ backgroundColor: theme.inputBg },
										operationInProgress && styles.buttonDisabled,
									]}
									onPress={() => setFormVisible(true)}
									disabled={operationInProgress || !isConnected}
								>
									<Text
										style={[
											styles.addButtonText,
											{ color: theme.textPlaceholder },
										]}
									>
										Create a new todo...
									</Text>
								</TouchableOpacity>
							</View>
						</SafeAreaView>
					</LinearGradient>
				</ImageBackground>

				<View
					style={[
						styles.contentArea,
						{ backgroundColor: mode === "light" ? "#F5F5F5" : "#1a1a1a" },
					]}
				>
					<View style={styles.contentWrapper}>
						<View
							style={[styles.contentCard, { backgroundColor: theme.surface }]}
						>
							{filteredTasks.length === 0 ? (
								<View style={styles.emptyState}>
									<Ionicons
										name="checkmark-done-circle-outline"
										size={64}
										color={theme.textTertiary}
									/>
									<Text
										style={[styles.emptyText, { color: theme.textTertiary }]}
									>
										{search ? "No todos found" : "No todos yet"}
									</Text>
									<Text
										style={[styles.emptySubtext, { color: theme.textTertiary }]}
									>
										{search
											? "Try a different search"
											: "Tap above to create your first todo"}
									</Text>
								</View>
							) : (
								<>
									<DraggableFlatList
										data={filteredTasks}
										renderItem={renderTaskItem}
										keyExtractor={(item) => item._id}
										onDragEnd={handleDragEnd}
										showsVerticalScrollIndicator={true}
										containerStyle={styles.flatListContainer}
										contentContainerStyle={styles.flatListContent}
									/>

									<View style={styles.bottomSection}>
										<View style={styles.stats}>
											<Text
												style={[
													styles.statsText,
													{ color: theme.textTertiary },
												]}
											>
												{stats.active} items left
											</Text>
											<TouchableOpacity
												onPress={handleClearCompleted}
												disabled={operationInProgress || !isConnected}
											>
												<Text
													style={[
														styles.clearCompleted,
														{ color: theme.textTertiary },
														(operationInProgress || !isConnected) &&
															styles.textDisabled,
													]}
												>
													{operationInProgress
														? "Clearing..."
														: "Clear Completed"}
												</Text>
											</TouchableOpacity>
										</View>
									</View>
								</>
							)}
						</View>

						<View
							style={[
								styles.filterContainer,
								{
									backgroundColor:
										mode === "light"
											? "#F5F5F5"
											: mode === "dark"
												? "#1a1a1a"
												: "#F5F5F5",
								},
							]}
						>
							<View style={styles.filters}>
								{(["all", "active", "completed"] as const).map((f) => (
									<TouchableOpacity
										key={f}
										onPress={() => setFilter(f)}
										style={styles.filterBtn}
									>
										<Text
											style={[
												styles.filterText,
												{
													color:
														filter === f
															? theme.filterActive
															: theme.filterInactive,
												},
												filter === f && styles.filterTextActive,
											]}
										>
											{f.charAt(0).toUpperCase() + f.slice(1)}
										</Text>
									</TouchableOpacity>
								))}
							</View>

							<Text style={[styles.dragHint, { color: theme.textTertiary }]}>
								Drag and drop to reorder list
							</Text>
						</View>
					</View>
				</View>

				<TaskEditor
					visible={formVisible}
					onClose={() => {
						setFormVisible(false);
						setEditingItem(null);
					}}
					onSubmit={editingItem ? handleUpdateTask : handleCreateTask}
					initialData={editingItem || undefined}
				/>

				<Toast />
			</View>
		</GestureHandlerRootView>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1 },
	container: { flex: 1 },
	loadingContainer: {
		flex: 1,
		justifyContent: "center",
		alignItems: "center",
		gap: 16,
	},
	loadingText: {
		fontSize: 16,
		fontWeight: "500",
		marginTop: 12,
	},
	errorContainer: {
		flex: 1,
		justifyContent: "center",
		alignItems: "center",
		padding: 24,
		gap: 12,
	},
	errorTitle: {
		fontSize: 24,
		fontWeight: "700",
		marginTop: 16,
	},
	errorText: {
		fontSize: 16,
		textAlign: "center",
		marginBottom: 8,
	},
	retryButton: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingHorizontal: 24,
		paddingVertical: 12,
		borderRadius: 8,
		marginTop: 16,
	},
	retryButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "600",
	},
	offlineBanner: {
		backgroundColor: "#DC2626",
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 8,
		paddingVertical: 8,
		paddingHorizontal: 16,
	},
	offlineBannerText: {
		color: "#FFFFFF",
		fontSize: 14,
		fontWeight: "600",
	},
	headerBg: {
		height: 250,
	},
	headerGradient: {
		flex: 1,
		alignItems: "center",
	},
	safeArea: {
		flex: 1,
		width: "100%",
		alignItems: "center",
	},
	headerWrapper: {
		width: "100%",
		maxWidth: 540,
		paddingHorizontal: 20,
	},
	header: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		paddingTop: 20,
		paddingBottom: 30,
		marginTop: 20,
	},
	title: {
		fontSize: 32,
		fontWeight: "700",
		color: "#FFFFFF",
		letterSpacing: 10,
	},
	themeToggle: {
		width: 44,
		height: 44,
		justifyContent: "center",
		alignItems: "center",
	},
	addButton: {
		borderRadius: 5,
		paddingVertical: 18,
		paddingHorizontal: 18,
		marginBottom: 20,
	},
	addButtonText: {
		fontSize: 18,
	},
	buttonDisabled: {
		opacity: 0.5,
	},
	contentArea: {
		flex: 1,
		alignItems: "center",
		paddingTop: 20,
	},
	contentWrapper: {
		width: "100%",
		maxWidth: 540,
		flex: 1,
		paddingHorizontal: 20,
	},
	contentCard: {
		flex: 1,
		borderRadius: 5,
		marginTop: Platform.OS === "web" ? (width > 768 ? -70 : -60) : -50,
		overflow: "hidden",
	},
	flatListContainer: {
		maxHeight: "80%",
	},
	flatListContent: {
		padding: 20,
		paddingBottom: 10,
	},
	bottomSection: {
		paddingHorizontal: 20,
		paddingBottom: 5,
	},
	emptyState: {
		flex: 1,
		justifyContent: "center",
		alignItems: "center",
		gap: 12,
	},
	emptyText: {
		fontSize: 18,
		fontWeight: "600",
		marginTop: 16,
	},
	emptySubtext: {
		fontSize: 14,
		textAlign: "center",
	},
	stats: {
		flexDirection: "row",
		justifyContent: "space-between",
		paddingVertical: 16,
		borderTopWidth: 1,
		borderTopColor: "rgba(0,0,0,0.05)",
	},
	statsText: {
		fontSize: 14,
	},
	clearCompleted: {
		fontSize: 14,
	},
	textDisabled: {
		opacity: 0.5,
	},
	filterContainer: {
		flex: 1 / 3,
		padding: 5,
		borderRadius: 10,
		alignItems: "center",
		justifyContent: "center",
	},
	filters: {
		flexDirection: "row",
		justifyContent: "center",
		gap: 10,
		paddingVertical: 5,
	},
	filterBtn: {
		paddingVertical: 4,
	},
	filterText: {
		fontSize: 14,
		fontWeight: "500",
	},
	filterTextActive: {
		fontWeight: "700",
	},
	dragHint: {
		textAlign: "center",
		fontSize: 14,
		paddingVertical: 12,
	},
});

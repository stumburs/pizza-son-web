<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import Checkbox from '#lib/components/Checkbox.svelte';
	import DataTable from '#lib/components/DataTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import Input from '#lib/components/Input.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Section from '#lib/components/Section.svelte';
	import Select from '#lib/components/Select.svelte';
	import Stat from '#lib/components/Stat.svelte';
	import StatGrid from '#lib/components/StatGrid.svelte';
	import TabPanel from '#lib/components/TabPanel.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import type { TableRowData } from '#lib/components/table';
	import type { TabItem } from '#lib/components/tabs';
	import {
		beginPanelLogin,
		deletePanelBertUser,
		exchangeAuthToken,
		fetchAuthMe,
		fetchPanelBertOverview,
		fetchPanelBertUser,
		fetchPanelCommands,
		fetchPanelListeners,
		logoutPanel,
		purgePanelBert,
		savePanelChanges
	} from '#lib/api/endpoints';
	import { ApiError } from '#lib/api/error';
	import type {
		AuthCallbackResponse,
		PanelBertOverview,
		PanelBertPurgeResponse,
		PanelBertUserResponse,
		PanelChange,
		PanelToggleItem
	} from '#lib/api/types';
	import { mockNotice, useMocks } from '#lib/config';
	import {
		formatDateTime,
		formatLocalInputValue,
		formatNumber,
		pluralize
	} from '#lib/utils/format';

	const SESSION_KEY = 'panel.session.v1';

	type Stage = 'checking' | 'login' | 'panel';
	type PendingMap = Record<string, boolean>;

	const PANEL_TABS: TabItem[] = [
		{ id: 'settings', label: 'Commands and listeners' },
		{ id: 'bertcheck', label: 'Bertcheck' }
	];

	function errorMessage(error: unknown, fallback: string): string {
		return error instanceof Error && error.message ? error.message : fallback;
	}

	function readStoredToken(): string | null {
		try {
			return sessionStorage.getItem(SESSION_KEY);
		} catch {
			return null;
		}
	}

	function storeToken(token: string) {
		try {
			sessionStorage.setItem(SESSION_KEY, token);
		} catch {
			// Session storage can be unavailable; the token stays in memory.
		}
	}

	function clearStoredToken() {
		try {
			sessionStorage.removeItem(SESSION_KEY);
		} catch {
			// Nothing to clear.
		}
	}

	function formatCountLabel(count: number, singular: string): string {
		return `${formatNumber(count)} ${pluralize(count, singular)}`;
	}

	// ---------------------------------------------------------------- session state

	let stage = $state<Stage>('checking');
	let sessionToken = $state<string | null>(null);
	let account = $state<{
		username: string;
		display_name: string;
		channels: string[];
	} | null>(null);
	let loggingIn = $state(false);
	let loginNotice = $state('');

	let sessionGeneration = 0;
	let channelGeneration = 0;

	// ---------------------------------------------------------------- channel, settings, and tabs

	let selectedChannel = $state('');
	let activeTab = $state('settings');

	let commands = $state<PanelToggleItem[]>([]);
	let listeners = $state<PanelToggleItem[]>([]);
	let commandsLoading = $state(false);
	let listenersLoading = $state(false);
	let commandsError = $state('');
	let listenersError = $state('');
	let pendingChanges = $state<PendingMap>({});
	let saving = $state(false);
	let saveStatus = $state('');
	let saveError = $state('');

	let commandsToken = 0;
	let listenersToken = 0;

	// ---------------------------------------------------------------- bertcheck state

	let bertOverview = $state<PanelBertOverview | null>(null);
	let bertOverviewLoading = $state(false);
	let bertOverviewError = $state('');
	let bertSelectedUser = $state('');
	let bertUser = $state<PanelBertUserResponse | null>(null);
	let bertUserLoading = $state(false);
	let bertUserError = $state('');
	let bertFrom = $state('');
	let bertUntil = $state('');
	let bertPartial = $state(false);
	let bertApproximate = $state(false);
	let bertCount = $state('');
	let bertBusy = $state(false);
	let bertActionError = $state('');
	let bertPurgeResult = $state<{ response: PanelBertPurgeResponse; user: string } | null>(null);
	let bertDeleteResult = $state<{ user: string; removed: number } | null>(null);

	let bertOverviewToken = 0;
	let bertUserToken = 0;

	// ---------------------------------------------------------------- derived view data

	const channelOptions = $derived(
		(account?.channels ?? []).map((channel) => ({ value: channel, label: `#${channel}` }))
	);

	const commandRows = $derived(
		commands.map((item) => ({
			key: `command:${item.name}`,
			name: item.name,
			description: item.description,
			enabled: item.enabled,
			checked: pendingChanges[`command:${item.name}`] ?? item.enabled,
			canDisable: item.can_disable
		}))
	);

	const listenerRows = $derived(
		listeners.map((item) => ({
			key: `listener:${item.name}`,
			name: item.name,
			description: item.description,
			enabled: item.enabled,
			checked: pendingChanges[`listener:${item.name}`] ?? item.enabled,
			canDisable: item.can_disable
		}))
	);

	const pendingCount = $derived(Object.keys(pendingChanges).length);
	const pendingLabel = $derived(
		pendingCount === 0
			? ''
			: `${formatNumber(pendingCount)} pending ${pluralize(pendingCount, 'change')}`
	);

	const displayName = $derived(account ? account.display_name || account.username : '');
	const canSave = $derived(
		pendingCount > 0 && !saving && Boolean(sessionToken) && Boolean(selectedChannel)
	);

	const bertUserOptions = $derived(
		(bertOverview?.users ?? []).map((user) => ({
			value: user.username,
			label: `${user.username} (${formatNumber(user.total)})`
		}))
	);

	const bertLogRange = $derived.by(() => {
		if (!bertOverview) return '';
		if (bertOverview.log_entries > 0) {
			return `Activation log: ${formatDateTime(bertOverview.log_starts)} to ${formatDateTime(bertOverview.log_ends)}.`;
		}
		return 'No activations logged yet.';
	});

	const bertUserLogNote = $derived.by(() => {
		if (!bertUser) return '';
		if (bertUser.channel_log_entries === 0) {
			return 'No activation log exists for this channel yet. Use approximate purge for older data; new activations are logged automatically.';
		}
		if (bertUser.log_entries === 0) return 'No activations logged for this user yet.';
		return `${formatCountLabel(bertUser.log_entries, 'logged activation')}: ${formatDateTime(bertUser.log_starts)} to ${formatDateTime(bertUser.log_ends)}.`;
	});

	const bertRecordRows = $derived.by<TableRowData[]>(() => {
		if (!bertUser) return [];
		return bertUser.records.map((record) => ({
			cells: [
				{ text: record.bert },
				{ text: formatNumber(record.count) },
				{ text: formatNumber(record.zazas) },
				{ text: formatNumber(record.zaza_ls) },
				{ text: formatNumber(record.double_zazas) },
				{ text: formatDateTime(record.first_seen) },
				{ text: formatDateTime(record.last_seen) }
			]
		}));
	});

	const bertLogRows = $derived.by<TableRowData[]>(() => {
		if (!bertUser) return [];
		return bertUser.log.map((entry) => ({
			cells: [
				{ text: formatDateTime(entry.timestamp) },
				{ text: entry.bert },
				{ text: entry.is_zaza ? 'yes' : '-' },
				{ text: entry.is_zaza_l ? 'yes' : '-' },
				{ text: entry.double_zaza ? 'yes' : '-' }
			]
		}));
	});

	const purgeByBertText = $derived.by(() => {
		if (!bertPurgeResult) return '';
		return Object.entries(bertPurgeResult.response.removed_by_bert ?? {})
			.map(([bert, count]) => `${bert} (${formatNumber(count)})`)
			.join(', ');
	});

	// ---------------------------------------------------------------- reset helpers

	function setBertLastHours(hours: number) {
		const until = new Date();
		const from = new Date(until.getTime() - hours * 60 * 60 * 1000);
		bertFrom = formatLocalInputValue(from);
		bertUntil = formatLocalInputValue(until);
	}

	function clearBertUser() {
		bertUserToken += 1;
		bertUser = null;
		bertUserError = '';
		bertUserLoading = false;
	}

	function resetBertTab() {
		bertOverviewToken += 1;
		bertOverview = null;
		bertOverviewError = '';
		bertOverviewLoading = false;
		bertSelectedUser = '';
		clearBertUser();
		bertPartial = false;
		bertApproximate = false;
		bertCount = '';
		bertBusy = false;
		bertActionError = '';
		bertPurgeResult = null;
		bertDeleteResult = null;
		setBertLastHours(2);
	}

	function resetPanelData() {
		commandsToken += 1;
		listenersToken += 1;
		commands = [];
		listeners = [];
		commandsLoading = false;
		listenersLoading = false;
		commandsError = '';
		listenersError = '';
		pendingChanges = {};
		saving = false;
		saveStatus = '';
		saveError = '';
		resetBertTab();
	}

	function handleAuthError(error: unknown): boolean {
		if (error instanceof ApiError && error.status === 401) {
			expireSession();
			return true;
		}
		return false;
	}

	function expireSession() {
		sessionGeneration += 1;
		channelGeneration += 1;
		sessionToken = null;
		account = null;
		clearStoredToken();
		resetPanelData();
		selectedChannel = '';
		activeTab = 'settings';
		loggingIn = false;
		stage = 'login';
		loginNotice = 'Your session expired. Log in again.';
	}

	function applySession(data: AuthCallbackResponse) {
		sessionGeneration += 1;
		channelGeneration += 1;
		sessionToken = data.token;
		storeToken(data.token);
		account = {
			username: data.username,
			display_name: data.display_name,
			channels: [...data.channels]
		};
		stage = 'panel';
		loggingIn = false;
		loginNotice = '';
		activeTab = 'settings';
		selectedChannel = data.channels[0] ?? '';
		resetPanelData();
		if (selectedChannel) {
			void loadCommands();
			void loadListeners();
		}
	}

	// ---------------------------------------------------------------- loading data

	async function loadCommands() {
		const token = sessionToken;
		const channel = selectedChannel;
		if (!token || !channel) return;
		const requestId = ++commandsToken;
		const sessionGen = sessionGeneration;
		const channelGen = channelGeneration;
		commandsLoading = true;
		commandsError = '';
		try {
			const items = await fetchPanelCommands(channel, token);
			if (
				requestId !== commandsToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			commands = items;
		} catch (error) {
			if (
				requestId !== commandsToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			if (handleAuthError(error)) return;
			commands = [];
			commandsError = errorMessage(error, 'Failed to load commands.');
		} finally {
			if (
				requestId === commandsToken &&
				sessionGen === sessionGeneration &&
				channelGen === channelGeneration
			) {
				commandsLoading = false;
			}
		}
	}

	async function loadListeners() {
		const token = sessionToken;
		const channel = selectedChannel;
		if (!token || !channel) return;
		const requestId = ++listenersToken;
		const sessionGen = sessionGeneration;
		const channelGen = channelGeneration;
		listenersLoading = true;
		listenersError = '';
		try {
			const items = await fetchPanelListeners(channel, token);
			if (
				requestId !== listenersToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			listeners = items;
		} catch (error) {
			if (
				requestId !== listenersToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			if (handleAuthError(error)) return;
			listeners = [];
			listenersError = errorMessage(error, 'Failed to load listeners.');
		} finally {
			if (
				requestId === listenersToken &&
				sessionGen === sessionGeneration &&
				channelGen === channelGeneration
			) {
				listenersLoading = false;
			}
		}
	}

	async function loadBertOverview() {
		const token = sessionToken;
		const channel = selectedChannel;
		if (!token || !channel) return;
		const requestId = ++bertOverviewToken;
		const sessionGen = sessionGeneration;
		const channelGen = channelGeneration;
		bertOverviewLoading = true;
		bertOverviewError = '';
		try {
			const data = await fetchPanelBertOverview(channel, token);
			if (
				requestId !== bertOverviewToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			bertOverview = data;
			const previous = bertSelectedUser;
			if (data.users.some((user) => user.username === previous)) {
				bertSelectedUser = previous;
			} else {
				bertSelectedUser = data.users[0]?.username ?? '';
			}
		} catch (error) {
			if (
				requestId !== bertOverviewToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			if (handleAuthError(error)) return;
			bertOverviewError = errorMessage(error, 'Failed to load bertcheck data.');
		} finally {
			if (
				requestId === bertOverviewToken &&
				sessionGen === sessionGeneration &&
				channelGen === channelGeneration
			) {
				bertOverviewLoading = false;
			}
		}
	}

	async function loadBertUser(user = bertSelectedUser) {
		const token = sessionToken;
		const channel = selectedChannel;
		if (!token || !channel) return;
		if (!user) {
			bertActionError = 'Choose a user first.';
			return;
		}
		const requestId = ++bertUserToken;
		const sessionGen = sessionGeneration;
		const channelGen = channelGeneration;
		bertUserLoading = true;
		bertUserError = '';
		bertUser = null;
		try {
			const data = await fetchPanelBertUser(channel, user, token, 50);
			if (
				requestId !== bertUserToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			bertUser = data;
		} catch (error) {
			if (
				requestId !== bertUserToken ||
				sessionGen !== sessionGeneration ||
				channelGen !== channelGeneration
			) {
				return;
			}
			if (handleAuthError(error)) return;
			bertUserError = errorMessage(error, 'Failed to load user.');
		} finally {
			if (
				requestId === bertUserToken &&
				sessionGen === sessionGeneration &&
				channelGen === channelGeneration
			) {
				bertUserLoading = false;
			}
		}
	}

	// ---------------------------------------------------------------- session actions

	async function initSession() {
		const rawHash = window.location.hash.startsWith('#')
			? window.location.hash.slice(1)
			: window.location.hash;
		let oauthToken: string | null = null;
		if (rawHash) {
			const params = new URLSearchParams(rawHash);
			oauthToken = params.get('access_token');
			if (oauthToken) {
				window.history.replaceState(
					null,
					'',
					`${window.location.pathname}${window.location.search}`
				);
			}
		}

		if (oauthToken) {
			loggingIn = true;
			stage = 'checking';
			try {
				const data = await exchangeAuthToken(oauthToken);
				applySession(data);
			} catch (error) {
				loggingIn = false;
				stage = 'login';
				loginNotice = `Login failed: ${errorMessage(error, 'Could not complete login.')}`;
			}
			return;
		}

		const stored = readStoredToken();
		if (!stored) {
			stage = 'login';
			return;
		}

		loggingIn = true;
		stage = 'checking';
		try {
			const me = await fetchAuthMe(stored);
			applySession({
				token: me.token || stored,
				username: me.username,
				display_name: me.display_name,
				channels: me.channels
			});
		} catch (error) {
			clearStoredToken();
			loggingIn = false;
			stage = 'login';
			if (!(error instanceof ApiError && error.status === 401)) {
				loginNotice = 'Could not restore the saved session. Log in again.';
			}
		}
	}

	async function login() {
		if (loggingIn) return;
		loggingIn = true;
		loginNotice = '';
		try {
			const response = await beginPanelLogin();
			if (response) {
				applySession(response);
			}
		} catch (error) {
			loggingIn = false;
			loginNotice = errorMessage(error, 'Could not start login.');
		}
	}

	async function logout() {
		const token = sessionToken;
		try {
			await logoutPanel(token ?? undefined);
		} catch {
			// The local session is cleared even if the server request fails.
		}
		sessionGeneration += 1;
		channelGeneration += 1;
		sessionToken = null;
		account = null;
		clearStoredToken();
		resetPanelData();
		selectedChannel = '';
		activeTab = 'settings';
		loggingIn = false;
		loginNotice = '';
		stage = 'login';
	}

	// ---------------------------------------------------------------- settings actions

	function changeChannel(value: string) {
		if (value === selectedChannel) return;
		selectedChannel = value;
		channelGeneration += 1;
		resetPanelData();
		if (!selectedChannel) return;
		void loadCommands();
		void loadListeners();
		if (activeTab === 'bertcheck') void loadBertOverview();
	}

	function handleTabChange(id: string) {
		if (id === 'bertcheck' && selectedChannel) {
			void loadBertOverview();
		}
	}

	function toggleChange(
		type: 'command' | 'listener',
		name: string,
		originalEnabled: boolean,
		checked: boolean
	) {
		const key = `${type}:${name}`;
		const next: PendingMap = { ...pendingChanges };
		if (checked === originalEnabled) {
			delete next[key];
		} else {
			next[key] = checked;
		}
		pendingChanges = next;
		saveError = '';
		saveStatus = '';
	}

	function buildChanges(): PanelChange[] {
		return Object.entries(pendingChanges).map<PanelChange>(([key, enable]) => {
			const separator = key.indexOf(':');
			const type = key.slice(0, separator);
			const name = key.slice(separator + 1);
			return type === 'listener' ? { type: 'listener', name, enable } : { type: 'command', name, enable };
		});
	}

	async function saveChanges() {
		const token = sessionToken;
		const channel = selectedChannel;
		if (!token || !channel || saving) return;
		const changes = buildChanges();
		if (changes.length === 0) return;

		const sessionGen = sessionGeneration;
		const channelGen = channelGeneration;
		saving = true;
		saveError = '';
		saveStatus = '';
		try {
			const result = await savePanelChanges({ channel, changes }, token);
			if (sessionGen !== sessionGeneration || channelGen !== channelGeneration) return;

			commands = commands.map((item) => {
				const change = changes.find(
					(entry) => entry.type === 'command' && entry.name === item.name
				);
				return change ? { ...item, enabled: change.enable } : item;
			});
			listeners = listeners.map((item) => {
				const change = changes.find(
					(entry) => entry.type === 'listener' && entry.name === item.name
				);
				return change ? { ...item, enabled: change.enable } : item;
			});
			pendingChanges = {};

			const parts: string[] = [];
			if (result.commands_updated > 0) {
				parts.push(formatCountLabel(result.commands_updated, 'command'));
			}
			if (result.listeners_updated > 0) {
				parts.push(formatCountLabel(result.listeners_updated, 'listener'));
			}
			saveStatus =
				parts.length > 0 ? `Saved. Updated ${parts.join(' and ')}.` : 'Saved. No settings changed.';

			await Promise.all([loadCommands(), loadListeners()]);
		} catch (error) {
			if (sessionGen !== sessionGeneration || channelGen !== channelGeneration) return;
			if (handleAuthError(error)) return;
			saveError = errorMessage(error, 'Failed to save changes.');
		} finally {
			if (sessionGen === sessionGeneration && channelGen === channelGeneration) {
				saving = false;
			}
		}
	}

	// ---------------------------------------------------------------- bertcheck actions

	function onApproximateChange(checked: boolean) {
		bertApproximate = checked;
		if (checked) {
			bertPartial = false;
		} else {
			bertCount = '';
		}
	}

	async function purgeBertUser() {
		const token = sessionToken;
		const channel = selectedChannel;
		if (!token || !channel || bertBusy) return;
		bertActionError = '';
		bertPurgeResult = null;
		bertDeleteResult = null;

		const user = bertSelectedUser;
		if (!user) {
			bertActionError = 'Choose a user first.';
			return;
		}
		if (!bertFrom || !bertUntil) {
			bertActionError = 'Choose a start and end time.';
			return;
		}
		const from = new Date(bertFrom);
		const until = new Date(bertUntil);
		if (Number.isNaN(from.getTime()) || Number.isNaN(until.getTime()) || from >= until) {
			bertActionError = 'The start of the range must be before the end.';
			return;
		}

		const approximate = bertApproximate;
		const partial = approximate ? false : bertPartial;
		let count = 0;
		if (approximate && bertCount.trim() !== '') {
			count = Number(bertCount);
			if (!Number.isInteger(count) || count <= 0) {
				bertActionError = 'Enter a positive whole number of berts to remove, or leave it blank to estimate.';
				return;
			}
		}

		const range = `${formatDateTime(from.toISOString())} and ${formatDateTime(until.toISOString())}`;
		let message: string;
		if (approximate && count > 0) {
			message = `Approximately remove ${formatNumber(count)} bert ${pluralize(count, 'check')} for ${user} between ${range}?\n\nBerts are picked at random. This updates the saved stats and cannot be undone.`;
		} else if (approximate) {
			message = `Approximately purge ${user}'s bert checks between ${range}?\n\nThe number of berts is estimated from the hourly counters and picked at random. This updates the saved stats and cannot be undone.`;
		} else {
			message = `Delete ${user}'s bert checks between ${range}?\n\nThis updates the saved stats and cannot be undone.`;
		}
		if (!window.confirm(message)) return;

		const sessionGen = sessionGeneration;
		const channelGen = channelGeneration;
		bertBusy = true;
		try {
			const response = await purgePanelBert(
				{
					channel,
					user,
					from: from.toISOString(),
					until: until.toISOString(),
					partial,
					approximate,
					count
				},
				token
			);
			if (sessionGen !== sessionGeneration || channelGen !== channelGeneration) return;
			bertPurgeResult = { response, user };
			await loadBertOverview();
			if (sessionGen !== sessionGeneration || channelGen !== channelGeneration) return;
			if (bertOverview?.users.some((item) => item.username === user)) {
				bertSelectedUser = user;
				await loadBertUser(user);
			} else {
				clearBertUser();
			}
		} catch (error) {
			if (sessionGen !== sessionGeneration || channelGen !== channelGeneration) return;
			if (handleAuthError(error)) return;
			bertActionError = errorMessage(error, 'Purge failed.');
		} finally {
			if (sessionGen === sessionGeneration && channelGen === channelGeneration) {
				bertBusy = false;
			}
		}
	}

	async function deleteBertUser() {
		const token = sessionToken;
		const channel = selectedChannel;
		if (!token || !channel || bertBusy) return;
		bertActionError = '';
		bertPurgeResult = null;
		bertDeleteResult = null;

		const user = bertSelectedUser;
		if (!user) {
			bertActionError = 'Choose a user first.';
			return;
		}
		const message = `Remove ${user} from ${channel} entirely?\n\nThis deletes all of their bert check history in this channel and cannot be undone.`;
		if (!window.confirm(message)) return;

		const sessionGen = sessionGeneration;
		const channelGen = channelGeneration;
		bertBusy = true;
		try {
			const response = await deletePanelBertUser({ channel, user }, token);
			if (sessionGen !== sessionGeneration || channelGen !== channelGeneration) return;
			bertDeleteResult = { user, removed: response.removed };
			clearBertUser();
			await loadBertOverview();
		} catch (error) {
			if (sessionGen !== sessionGeneration || channelGen !== channelGeneration) return;
			if (handleAuthError(error)) return;
			bertActionError = errorMessage(error, 'Failed to delete the user.');
		} finally {
			if (sessionGen === sessionGeneration && channelGen === channelGeneration) {
				bertBusy = false;
			}
		}
	}

	// ---------------------------------------------------------------- lifecycle

	onMount(() => {
		void initSession();
	});
</script>

{#if stage === 'checking'}
	<PageHeader title="Control panel" description="Checking your session." />
	<Loading label="session" />
{:else if stage === 'login'}
	<PageHeader
		title="Control panel"
		description="Log in with your Twitch account to manage commands and listeners."
	/>

	{#if useMocks}
		<Notice tone="info">
			<p>{mockNotice}</p>
		</Notice>
	{/if}

	{#if loginNotice}
		<Notice tone="error">
			<p>{loginNotice}</p>
		</Notice>
	{/if}

	<Section title="Login">
		<p class="login-text">
			The panel manages bot commands, listeners, and bertcheck history for channels linked to your
			Twitch account.
		</p>
		<div class="login-actions">
			<Button variant="primary" onclick={() => void login()} disabled={loggingIn}>
				{loggingIn ? 'Logging in...' : 'Log in with Twitch'}
			</Button>
			{#if loggingIn}
				<Loading label="login" />
			{/if}
		</div>
	</Section>
{:else if stage === 'panel' && account}
	<PageHeader title="Control panel">
		<span class="account">Signed in as <strong>{displayName}</strong></span>
		<Button variant="secondary" size="sm" onclick={() => void logout()}>Log out</Button>
	</PageHeader>

	{#if useMocks}
		<Notice tone="info">
			<p>{mockNotice}</p>
		</Notice>
	{/if}

	{#if account.channels.length === 0}
		<EmptyState
			title="No channels available"
			message="This Twitch account is not linked to any channels in the panel."
		/>
	{:else}
		<div class="channel-row">
			<div class="field-wrap">
				<Select
					label="Channel"
					options={channelOptions}
					value={selectedChannel}
					onValueChange={changeChannel}
				/>
			</div>
		</div>

		<Tabs
			label="Panel sections"
			tabs={PANEL_TABS}
			bind:value={activeTab}
			idPrefix="panel"
			panelId="panel-panel"
			onchange={handleTabChange}
		/>

		<TabPanel idPrefix="panel" value={activeTab}>
			{#if activeTab === 'settings'}
				<div class="settings-grid">
					<Section title={`Commands (${formatNumber(commands.length)})`}>
						{#if commandsLoading && commands.length === 0}
							<Loading label="commands" />
						{:else if commandsError && commands.length === 0}
							<ErrorMessage message={commandsError}>
								<Button variant="secondary" size="sm" onclick={() => void loadCommands()}>
									Try again
								</Button>
							</ErrorMessage>
						{:else if commands.length === 0}
							<EmptyState message="No commands are available for this channel." />
						{:else}
							{#if commandsError}
								<Notice tone="warning">
									<p>Refresh failed. Showing the last loaded commands. {commandsError}</p>
								</Notice>
							{/if}
							<ul class="toggle-list">
								{#each commandRows as row (row.key)}
									<li class="toggle-item">
										<div class="toggle-info">
											<span class="toggle-name"><code>!{row.name}</code></span>
											<span class="toggle-desc">{row.description}</span>
											{#if !row.canDisable}
												<span class="toggle-note">Protected</span>
											{/if}
										</div>
										<div class="toggle-control">
											<Checkbox
												label={`Enable command ${row.name}`}
												checked={row.checked}
												disabled={!row.canDisable || saving || bertBusy}
												hideLabel
												onchange={(checked) =>
													toggleChange('command', row.name, row.enabled, checked)}
											/>
										</div>
									</li>
								{/each}
							</ul>
						{/if}
					</Section>

					<Section title={`Listeners (${formatNumber(listeners.length)})`}>
						{#if listenersLoading && listeners.length === 0}
							<Loading label="listeners" />
						{:else if listenersError && listeners.length === 0}
							<ErrorMessage message={listenersError}>
								<Button variant="secondary" size="sm" onclick={() => void loadListeners()}>
									Try again
								</Button>
							</ErrorMessage>
						{:else if listeners.length === 0}
							<EmptyState message="No listeners are available for this channel." />
						{:else}
							{#if listenersError}
								<Notice tone="warning">
									<p>Refresh failed. Showing the last loaded listeners. {listenersError}</p>
								</Notice>
							{/if}
							<ul class="toggle-list">
								{#each listenerRows as row (row.key)}
									<li class="toggle-item">
										<div class="toggle-info">
											<span class="toggle-name">{row.name}</span>
											<span class="toggle-desc">{row.description}</span>
											{#if !row.canDisable}
												<span class="toggle-note">Protected</span>
											{/if}
										</div>
										<div class="toggle-control">
											<Checkbox
												label={`Enable listener ${row.name}`}
												checked={row.checked}
												disabled={!row.canDisable || saving || bertBusy}
												hideLabel
												onchange={(checked) =>
													toggleChange('listener', row.name, row.enabled, checked)}
											/>
										</div>
									</li>
								{/each}
							</ul>
						{/if}
					</Section>
				</div>

				<div class="save-bar">
					<div class="save-info">
						{#if saveError}
							<p class="status is-error" role="alert">{saveError}</p>
						{:else if saveStatus}
							<p class="status is-success" role="status">{saveStatus}</p>
						{:else if pendingCount > 0}
							<p class="status" role="status">{pendingLabel}</p>
						{/if}
					</div>
					<Button variant="primary" onclick={() => void saveChanges()} disabled={!canSave}>
						{saving ? 'Saving...' : 'Save changes'}
					</Button>
				</div>
			{:else if activeTab === 'bertcheck'}
				<Section title="Channel overview" description="Logged bert activations and users for this channel.">
					{#snippet actions()}
						<Button
							variant="secondary"
							size="sm"
							onclick={() => void loadBertOverview()}
							disabled={bertOverviewLoading || bertBusy}
						>
							{bertOverviewLoading ? 'Refreshing...' : 'Refresh'}
						</Button>
					{/snippet}

					{#if bertOverviewLoading && !bertOverview}
						<Loading label="bertcheck data" />
					{:else if bertOverviewError && !bertOverview}
						<ErrorMessage message={bertOverviewError}>
							<Button variant="secondary" size="sm" onclick={() => void loadBertOverview()}>
								Try again
							</Button>
						</ErrorMessage>
					{:else if !bertOverview}
						<EmptyState message="No bertcheck overview is available for this channel." />
					{:else}
						{#if bertOverviewError}
							<Notice tone="warning">
								<p>Refresh failed. Showing the last loaded overview. {bertOverviewError}</p>
							</Notice>
						{/if}
						<StatGrid>
							<Stat label="Total bert checks" value={formatNumber(bertOverview.total_activations)} />
							<Stat label="Users" value={formatNumber(bertOverview.user_count)} />
							<Stat label="Active berts" value={formatNumber(bertOverview.berts.length)} />
							<Stat label="Logged activations" value={formatNumber(bertOverview.log_entries)} />
						</StatGrid>
						<p class="meta">{bertLogRange}</p>
						{#if bertOverview.berts.length === 0}
							<p class="meta">No active berts configured.</p>
						{:else}
							<p class="bert-names">{bertOverview.berts.join(', ')}</p>
						{/if}
					{/if}
				</Section>

				<Section
					title="User activity"
					description="Inspect a user's bert records and recent activation log."
				>
					<div class="user-row">
						<div class="field-wrap">
							<Select
								label="User"
								options={bertUserOptions}
								value={bertSelectedUser}
								onValueChange={(value) => {
									bertSelectedUser = value;
									bertActionError = '';
								}}
								disabled={bertUserOptions.length === 0 || bertBusy || bertUserLoading}
							/>
						</div>
						<Button
							variant="secondary"
							onclick={() => void loadBertUser()}
							disabled={!bertSelectedUser || bertBusy || bertUserLoading}
						>
							{bertUserLoading ? 'Loading...' : 'Inspect user'}
						</Button>
					</div>

					{#if bertUserLoading && !bertUser}
						<Loading label="user activity" />
					{:else if bertUserError}
						<ErrorMessage message={bertUserError}>
							<Button variant="secondary" size="sm" onclick={() => void loadBertUser()}>
								Try again
							</Button>
						</ErrorMessage>
					{:else if !bertUser}
						<EmptyState message="Choose a user and inspect their activity." />
					{:else}
						<div class="bert-user-head">
							<strong>{bertUser.username}</strong>
							<span>{formatCountLabel(bertUser.total, 'bert check')}</span>
						</div>
						<p class="meta">
							{formatNumber(bertUser.zazas)} zazas, {formatNumber(bertUser.zaza_ls)} zazaLs,
							{formatNumber(bertUser.double_zazas)} double zazas. {bertUserLogNote}
						</p>

						<h3 class="subhead">Bert records</h3>
						{#if bertRecordRows.length === 0}
							<EmptyState message="No bert records." />
						{:else}
							<DataTable
								label="Bert records for the selected user"
								columns={[
									{ label: 'Bert' },
									{ label: 'Count', numeric: true },
									{ label: 'Zazas', numeric: true },
									{ label: 'ZazaLs', numeric: true },
									{ label: 'Double', numeric: true },
									{ label: 'First seen' },
									{ label: 'Last seen' }
								]}
								rows={bertRecordRows}
							/>
						{/if}

						<h3 class="subhead">Activation log</h3>
						{#if bertLogRows.length === 0}
							<EmptyState message="No logged activations to show." />
						{:else}
							<DataTable
								label="Recent activations for the selected user"
								columns={[
									{ label: 'Time' },
									{ label: 'Bert' },
									{ label: 'Zaza' },
									{ label: 'ZazaL' },
									{ label: 'Double' }
								]}
								rows={bertLogRows}
							/>
						{/if}
					{/if}
				</Section>

				<Section
					title="Purge activations"
					description="Deletes the selected user's bert checks in the range and updates totals, records, and timelines. The activation log must cover the range unless partial removal is allowed. Use approximate for older data that predates the log."
				>
					<form
						class="purge-form"
						onsubmit={(event) => {
							event.preventDefault();
							void purgeBertUser();
						}}
					>
						<div class="form-row">
							<Input
								label="From"
								type="datetime-local"
								value={bertFrom}
								onValueChange={(value) => (bertFrom = value)}
								disabled={bertBusy}
							/>
							<Input
								label="Until"
								type="datetime-local"
								value={bertUntil}
								onValueChange={(value) => (bertUntil = value)}
								disabled={bertBusy}
							/>
							<Input
								label="Berts to remove"
								type="number"
								min="1"
								step="1"
								placeholder="Estimate from activity"
								value={bertCount}
								onValueChange={(value) => (bertCount = value)}
								disabled={!bertApproximate || bertBusy}
								hint="Leave blank to estimate the count from hourly activity."
							/>
						</div>

						<div class="checks">
							<Checkbox
								label="Allow partial range (the activation log starts later)"
								checked={bertPartial}
								disabled={bertApproximate || bertBusy}
								onchange={(checked) => (bertPartial = checked)}
							/>
							<Checkbox
								label="Approximate purge for data before the activation log (randomly removes berts)"
								checked={bertApproximate}
								disabled={bertBusy}
								onchange={onApproximateChange}
							/>
						</div>

						<div class="actions">
							<Button
								variant="secondary"
								size="sm"
								onclick={() => setBertLastHours(2)}
								disabled={bertBusy}
							>
								Set last 2h
							</Button>
							<Button
								variant="secondary"
								size="sm"
								onclick={() => setBertLastHours(24)}
								disabled={bertBusy}
							>
								Set last 24h
							</Button>
							<Button
								type="submit"
								variant="primary"
								disabled={!bertSelectedUser || bertBusy}
							>
								{bertBusy ? 'Working...' : 'Purge range'}
							</Button>
							<Button
								variant="danger"
								onclick={() => void deleteBertUser()}
								disabled={!bertSelectedUser || bertBusy}
							>
								Delete user entirely
							</Button>
						</div>
					</form>

					{#if bertActionError}
						<Notice tone="error">
							<p>{bertActionError}</p>
						</Notice>
					{/if}

					{#if bertPurgeResult}
						<Notice tone="success">
							<p>
								Removed <strong>{formatNumber(bertPurgeResult.response.removed)}</strong>
								{pluralize(bertPurgeResult.response.removed, 'activation')} for
								<strong>{bertPurgeResult.user}</strong>.
							</p>
							{#if purgeByBertText}
								<p>{purgeByBertText}</p>
							{/if}
							{#if bertPurgeResult.response.approximate}
								<p>
									Approximate purge: berts were chosen at random from the hourly counters. Zaza
									counts were clamped to the remaining activations.
								</p>
							{/if}
							{#if bertPurgeResult.response.partial}
								<p>
									Partial purge: the log starts at
									{formatDateTime(bertPurgeResult.response.log_starts)}, so older aggregates were
									left unchanged.
								</p>
							{/if}
							{#if bertPurgeResult.response.user_removed}
								<p>The user has no activity left and was removed from the channel.</p>
							{/if}
							{#each bertPurgeResult.response.warnings ?? [] as warning (warning)}
								<p>{warning}</p>
							{/each}
						</Notice>
					{/if}

					{#if bertDeleteResult}
						<Notice tone="success">
							<p>
								Removed <strong>{bertDeleteResult.user}</strong> from the channel
								({formatCountLabel(bertDeleteResult.removed, 'logged activation')}).
							</p>
						</Notice>
					{/if}
				</Section>
			{/if}
		</TabPanel>
	{/if}
{/if}

<style lang="scss">
	@use 'mixins' as m;

	.account {
		color: var(--color-text-muted);
		font-size: var(--text-sm);

		strong {
			color: var(--color-text);
			font-weight: var(--weight-medium);
		}
	}

	.login-text {
		margin: 0 0 var(--space-4);
		max-width: var(--width-prose);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.login-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
	}

	.channel-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-6);
	}

	.field-wrap {
		flex: 1 1 var(--size-field-basis);
		min-width: 0;
		max-width: var(--size-field-max);
	}

	.settings-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0 var(--space-8);
		align-items: start;

		@include m.respond(lg) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.toggle-list {
		margin: 0;
		border-top: var(--border-width) solid var(--color-border);
	}

	.toggle-item {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-3);
		border-bottom: var(--border-width) solid var(--color-border);
	}

	.toggle-info {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
	}

	.toggle-name {
		display: block;
		max-width: 100%;
		overflow: hidden;
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.toggle-desc {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}

	.toggle-note {
		color: var(--color-text-faint);
		font-size: var(--text-xs);
	}

	.toggle-control {
		flex: 0 0 auto;
	}

	.save-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-top: var(--space-6);
		padding-top: var(--space-4);
		border-top: var(--border-width) solid var(--color-border);
	}

	.save-info {
		flex: 1 1 var(--size-field-basis);
		min-width: 0;
	}

	.status {
		margin: 0;
		color: var(--color-text-muted);
		font-size: var(--text-sm);

		&.is-error {
			color: var(--color-danger);
		}

		&.is-success {
			color: var(--color-success);
		}
	}

	.meta {
		margin: var(--space-3) 0 0;
		max-width: var(--width-prose);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.bert-names {
		margin: var(--space-2) 0 0;
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
	}

	.user-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}

	.bert-user-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		margin-bottom: var(--space-1);

		strong {
			min-width: 0;
			max-width: 100%;
			overflow: hidden;
			color: var(--color-text);
			font-family: var(--font-mono);
			font-weight: var(--weight-medium);
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		span {
			color: var(--color-text-muted);
			font-size: var(--text-sm);
		}
	}

	.subhead {
		margin: var(--space-6) 0 var(--space-2);
		font-size: var(--text-md);
	}

	.form-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		align-items: end;
		max-width: var(--width-prose);
		margin-bottom: var(--space-4);

		@include m.respond(sm) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		@include m.respond(md) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	.checks {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		max-width: var(--width-prose);
		margin-bottom: var(--space-4);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>

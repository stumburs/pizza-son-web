export type TableSortDirection = 'asc' | 'desc';

export interface TableSortState {
	key: string;
	direction: TableSortDirection;
}

export interface TableColumn {
	label: string;
	labelImages?: string[];
	numeric?: boolean;
	sortKey?: string;
}

export type TableCellDot = 'live' | 'offline';

export interface TableCellData {
	text: string;
	href?: string;
	linkVariant?: 'default' | 'strong';
	image?: string;
	images?: string[];
	emotes?: string[];
	dot?: TableCellDot;
}

export interface TableRowData {
	cells: TableCellData[];
}

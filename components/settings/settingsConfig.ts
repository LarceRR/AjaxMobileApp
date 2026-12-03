import {
  Bell,
  Camera,
  CircleUserRound,
  House,
  Languages,
  LockKeyhole,
  Palette,
  Plug,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react-native';

export type SettingsRoute = '/(tabs)/settings/profile' | '/(tabs)/settings/placeholder';

export type SettingsItem = {
  id: string;
  title: string;
  description: string;
  keywords: string[];
  icon: LucideIcon;
  group: 'profile' | 'home' | 'management' | 'notifications' | 'app';
  route: SettingsRoute;
  params?: { settingId: string };
};

export type SettingsGroup = {
  id: SettingsItem['group'];
  title: string;
  items: SettingsItem[];
};

export const settingsGroups: SettingsGroup[] = [
  {
    id: 'profile',
    title: 'Профиль',
    items: [
      {
        id: 'my-profile',
        title: 'Мой профиль',
        description: 'Фото, имя и контактные данные',
        keywords: ['аккаунт', 'аватар', 'email', 'имя', 'профиль'],
        icon: CircleUserRound,
        group: 'profile',
        route: '/(tabs)/settings/profile',
      },
    ],
  },
  {
    id: 'home',
    title: 'Дом',
    items: [
      {
        id: 'home-info',
        title: 'Информация о доме',
        description: 'Название, адрес и общие данные',
        keywords: ['дом', 'адрес', 'название', 'информация'],
        icon: House,
        group: 'home',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'home-info' },
      },
      {
        id: 'rooms',
        title: 'Помещения',
        description: 'Комнаты и зоны дома',
        keywords: ['дом', 'комнаты', 'помещения', 'зоны'],
        icon: Camera,
        group: 'home',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'rooms' },
      },
      {
        id: 'members',
        title: 'Участники',
        description: 'Пользователи, имеющие доступ к дому',
        keywords: ['доступ', 'люди', 'участники', 'пользователи'],
        icon: Users,
        group: 'home',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'members' },
      },
      {
        id: 'roles',
        title: 'Роли и права доступа',
        description: 'Управление доступом участников',
        keywords: ['доступ', 'права', 'роли', 'разрешения'],
        icon: ShieldCheck,
        group: 'home',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'roles' },
      },
    ],
  },
  {
    id: 'management',
    title: 'Управление домом',
    items: [
      {
        id: 'devices',
        title: 'Устройства',
        description: 'Устройства и датчики AJAX',
        keywords: ['датчики', 'оборудование', 'устройства'],
        icon: Smartphone,
        group: 'management',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'devices' },
      },
      {
        id: 'scenarios',
        title: 'Сценарии',
        description: 'Быстрые сценарии и режимы',
        keywords: ['режимы', 'сценарии'],
        icon: Sparkles,
        group: 'management',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'scenarios' },
      },
      {
        id: 'automations',
        title: 'Автоматизации',
        description: 'Правила для автоматического управления',
        keywords: ['автоматизация', 'правила', 'события'],
        icon: Workflow,
        group: 'management',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'automations' },
      },
      {
        id: 'integrations',
        title: 'Интеграции',
        description: 'Подключённые сервисы и платформы',
        keywords: ['интеграции', 'сервисы', 'подключения'],
        icon: Plug,
        group: 'management',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'integrations' },
      },
    ],
  },
  {
    id: 'notifications',
    title: 'Уведомления',
    items: [
      {
        id: 'push',
        title: 'Push-уведомления',
        description: 'Получение уведомлений на устройство',
        keywords: ['push', 'уведомления', 'оповещения'],
        icon: Bell,
        group: 'notifications',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'push' },
      },
    ],
  },
  {
    id: 'app',
    title: 'Приложение',
    items: [
      {
        id: 'appearance',
        title: 'Внешний вид',
        description: 'Тема и оформление',
        keywords: ['тема', 'цвет', 'внешний вид', 'оформление'],
        icon: Palette,
        group: 'app',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'appearance' },
      },
      {
        id: 'language',
        title: 'Язык',
        description: 'Язык интерфейса приложения',
        keywords: ['язык', 'локализация'],
        icon: Languages,
        group: 'app',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'language' },
      },
      {
        id: 'privacy',
        title: 'Конфиденциальность',
        description: 'Данные и параметры приватности',
        keywords: ['данные', 'конфиденциальность', 'приватность'],
        icon: LockKeyhole,
        group: 'app',
        route: '/(tabs)/settings/placeholder',
        params: { settingId: 'privacy' },
      },
    ],
  },
];


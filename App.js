import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Alert,
  Modal,
  Linking,
  Share,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import * as Print from 'expo-print';

const STORAGE_COUPONS = '@cuponera_pro_coupons_v1';
const STORAGE_CONFIG = '@cuponera_pro_config_v1';

const COLOR_PALETTE = [
  { name: 'Azul Ejecutivo', hex: '#1D4ED8' },
  { name: 'Esmeralda', hex: '#047857' },
  { name: 'Borgoña', hex: '#991B1B' },
  { name: 'Naranja Comercio', hex: '#C2410C' },
  { name: 'Violeta', hex: '#6D28D9' },
  { name: 'Negro Clásico', hex: '#111827' },
];

const DEFAULT_CONFIG = {
  businessName: 'MI COMERCIO',
  category: 'Indumentaria y Accesorios',
  phone: '',
  address: '',
  accentColor: '#1D4ED8',
  pin: '1234',
};

export default function App() {
  const [activeTab, setActiveTab] = useState('create'); // 'create' | 'list' | 'settings'
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [coupons, setCoupons] = useState([]);

  // Formulario nuevo cupón
  const [couponType, setCouponType] = useState('PERCENT'); // 'PERCENT' | 'AMOUNT' | 'GIFT'
  const [valueInput, setValueInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientDni, setClientDni] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [validDays, setValidDays] = useState('30');
  const [notes, setNotes] = useState('');

  // Listado y filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'REDEEMED' | 'CANCELLED'

  // Modal de Ticket / Vista Previa
  const [selectedCoupon, setSelectedCoupon] = useState(null);
  const ticketRef = useRef(null);

  // Modal de Seguridad PIN
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pendingAction, setPendingAction] = useState(null); // { type: 'REDEEM' | 'CANCEL' | 'SAVE_CONFIG', couponId?: string }

  // Estados temporales de configuración
  const [editBusinessName, setEditBusinessName] = useState(DEFAULT_CONFIG.businessName);
  const [editCategory, setEditCategory] = useState(DEFAULT_CONFIG.category);
  const [editPhone, setEditPhone] = useState(DEFAULT_CONFIG.phone);
  const [editAddress, setEditAddress] = useState(DEFAULT_CONFIG.address);
  const [editColor, setEditColor] = useState(DEFAULT_CONFIG.accentColor);
  const [editPin, setEditPin] = useState(DEFAULT_CONFIG.pin);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      const savedConfig = await AsyncStorage.getItem(STORAGE_CONFIG);
      if (savedConfig) {
        const parsed = JSON.parse(savedConfig);
        setConfig(parsed);
        setEditBusinessName(parsed.businessName);
        setEditCategory(parsed.category);
        setEditPhone(parsed.phone);
        setEditAddress(parsed.address);
        setEditColor(parsed.accentColor);
        setEditPin(parsed.pin);
      }
      const savedCoupons = await AsyncStorage.getItem(STORAGE_COUPONS);
      if (savedCoupons) {
        setCoupons(JSON.parse(savedCoupons));
      }
    } catch (e) {
      console.log('Error cargando datos', e);
    }
  };

  const persistCoupons = async (updated) => {
    setCoupons(updated);
    try {
      await AsyncStorage.setItem(STORAGE_COUPONS, JSON.stringify(updated));
    } catch (e) {
      Alert.alert('Error', 'No se pudo guardar en el almacenamiento local.');
    }
  };

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let randomPart = '';
    for (let i = 0; i < 6; i++) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `CP-${randomPart}`;
  };

  const formatDate = (isoString) => {
    const d = new Date(isoString);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const handleCreateCoupon = async () => {
    if (!valueInput.trim()) {
      Alert.alert('Falta el beneficio', 'Ingresá el porcentaje o el monto del cupón.');
      return;
    }
    if (!clientName.trim()) {
      Alert.alert('Falta el cliente', 'Ingresá el nombre y apellido del beneficiario.');
      return;
    }

    const daysNum = parseInt(validDays, 10) || 30;
    const now = new Date();
    const expires = new Date(now.getTime() + daysNum * 24 * 60 * 60 * 1000);

    const newCoupon = {
      id: Date.now().toString(),
      code: generateCode(),
      type: couponType,
      value: valueInput.trim(),
      title:
        titleInput.trim() ||
        (couponType === 'GIFT'
          ? 'TARJETA DE REGALO'
          : couponType === 'PERCENT'
          ? 'CUPÓN DE DESCUENTO'
          : 'VOUCHER PROMOCIONAL'),
      clientName: clientName.trim(),
      clientDni: clientDni.trim(),
      clientPhone: clientPhone.trim(),
      notes: notes.trim(),
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      status: 'ACTIVE', // 'ACTIVE' | 'REDEEMED' | 'CANCELLED'
      redeemedAt: null,
    };

    const updated = [newCoupon, ...coupons];
    await persistCoupons(updated);

    // Limpiar formulario
    setValueInput('');
    setTitleInput('');
    setClientName('');
    setClientDni('');
    setClientPhone('');
    setNotes('');

    // Abrir ticket listo para enviar/imprimir
    setSelectedCoupon(newCoupon);
  };

  const formatBenefitText = (coupon) => {
    if (coupon.type === 'PERCENT') return `${coupon.value}% OFF`;
    return `$${coupon.value}`;
  };

  const buildShareText = (coupon) => {
    const benefit = formatBenefitText(coupon);
    const lines = [
      `🎟️ *${coupon.title}*`,
      `🏪 *${config.businessName}* (${config.category})`,
      `━━━━━━━━━━━━━━━━━━`,
      `🎁 *BENEFICIO:* ${benefit}`,
      `🔑 *CÓDIGO:* ${coupon.code}`,
      `👤 *TITULAR:* ${coupon.clientName}${coupon.clientDni ? ` (DNI: ${coupon.clientDni})` : ''}`,
      `📅 *VÁLIDO HASTA:* ${formatDate(coupon.expiresAt)}`,
      coupon.notes ? `📝 *CONDICIONES:* ${coupon.notes}` : null,
      config.address ? `📍 *DIRECCIÓN:* ${config.address}` : null,
      config.phone ? `📞 *CONTACTO:* ${config.phone}` : null,
      `━━━━━━━━━━━━━━━━━━`,
      `_Presentá este ticket al momento de tu compra. Válido por un único uso._`,
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleSendWhatsApp = async (coupon) => {
    const message = encodeURIComponent(buildShareText(coupon));
    const cleanPhone = (coupon.clientPhone || '').replace(/\D/g, '');
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${message}`
      : `https://wa.me/?text=${message}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        await Share.share({ message: buildShareText(coupon) });
      }
    } catch (e) {
      await Share.share({ message: buildShareText(coupon) });
    }
  };

  const handleSendTelegram = async (coupon) => {
    const message = encodeURIComponent(buildShareText(coupon));
    const url = `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${message}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        await Share.share({ message: buildShareText(coupon) });
      }
    } catch (e) {
      await Share.share({ message: buildShareText(coupon) });
    }
  };

  const handleShareTicketImage = async () => {
    try {
      if (!ticketRef.current) return;
      const uri = await ticketRef.current.capture();
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Enviar imagen del cupón',
        });
      } else {
        Alert.alert('No disponible', 'Tu dispositivo no soporta compartir imágenes directamente.');
      }
    } catch (e) {
      Alert.alert('Error', 'No se pudo generar la imagen del cupón.');
    }
  };

  const handleDownloadTicketImage = async () => {
    try {
      if (!ticketRef.current) return;
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permiso requerido',
          'Habilitá el permiso de galería para descargar el cupón en tu teléfono.'
        );
        return;
      }
      const uri = await ticketRef.current.capture();
      await MediaLibrary.saveToLibraryAsync(uri);
      Alert.alert('Descargado', 'El cupón se guardó como imagen en tu galería.');
    } catch (e) {
      Alert.alert('Error', 'No se pudo guardar la imagen en la galería.');
    }
  };

  const handlePrintOrPdf = async (coupon) => {
    const benefit = formatBenefitText(coupon);
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body {
              font-family: Helvetica, Arial, sans-serif;
              padding: 24px;
              background: #ffffff;
              color: #111827;
            }
            .ticket {
              max-width: 420px;
              margin: 0 auto;
              border: 2px dashed ${config.accentColor};
              border-radius: 16px;
              overflow: hidden;
            }
            .header {
              background: ${config.accentColor};
              color: #ffffff;
              padding: 20px;
              text-align: center;
            }
            .biz-name {
              font-size: 22px;
              font-weight: bold;
              margin: 0;
              letter-spacing: 1px;
            }
            .biz-cat {
              font-size: 12px;
              opacity: 0.9;
              margin-top: 4px;
            }
            .body {
              padding: 22px;
              text-align: center;
            }
            .coupon-title {
              font-size: 13px;
              font-weight: bold;
              color: #6B7280;
              letter-spacing: 1.5px;
              text-transform: uppercase;
            }
            .benefit {
              font-size: 42px;
              font-weight: 900;
              color: ${config.accentColor};
              margin: 12px 0;
            }
            .code-box {
              background: #F3F4F6;
              border: 1px solid #D1D5DB;
              border-radius: 8px;
              padding: 10px 16px;
              font-size: 20px;
              font-weight: bold;
              letter-spacing: 3px;
              margin: 14px 0;
            }
            .details {
              text-align: left;
              font-size: 13px;
              line-height: 1.6;
              border-top: 1px solid #E5E7EB;
              padding-top: 14px;
              margin-top: 14px;
            }
            .footer {
              background: #F9FAFB;
              padding: 12px 20px;
              font-size: 11px;
              color: #6B7280;
              text-align: center;
              border-top: 1px solid #E5E7EB;
            }
          </style>
        </head>
        <body>
          <div class="ticket">
            <div class="header">
              <p class="biz-name">${config.businessName}</p>
              <p class="biz-cat">${config.category}</p>
            </div>
            <div class="body">
              <div class="coupon-title">${coupon.title}</div>
              <div class="benefit">${benefit}</div>
              <div class="code-box">${coupon.code}</div>
              <div class="details">
                <div><strong>Titular:</strong> ${coupon.clientName}</div>
                ${coupon.clientDni ? `<div><strong>DNI:</strong> ${coupon.clientDni}</div>` : ''}
                <div><strong>Emisión:</strong> ${formatDate(coupon.createdAt)}</div>
                <div><strong>Vencimiento:</strong> ${formatDate(coupon.expiresAt)}</div>
                ${coupon.notes ? `<div><strong>Condiciones:</strong> ${coupon.notes}</div>` : ''}
              </div>
            </div>
            <div class="footer">
              ${config.address ? `${config.address} • ` : ''}${config.phone || 'Válido por un único uso'}
            </div>
          </div>
        </body>
      </html>
    `;
    try {
      await Print.printAsync({ html });
    } catch (e) {
      Alert.alert('Error de impresión', 'No se pudo abrir el asistente de impresión o PDF.');
    }
  };

  const requestPinForAction = (action) => {
    setPendingAction(action);
    setPinInput('');
    setPinModalVisible(true);
  };

  const confirmPinAction = async () => {
    if (pinInput !== config.pin) {
      Alert.alert('PIN incorrecto', 'La clave de seguridad ingresada no es válida.');
      return;
    }
    setPinModalVisible(false);

    if (!pendingAction) return;

    if (pendingAction.type === 'REDEEM') {
      const updated = coupons.map((c) =>
        c.id === pendingAction.couponId
          ? { ...c, status: 'REDEEMED', redeemedAt: new Date().toISOString() }
          : c
      );
      await persistCoupons(updated);
      if (selectedCoupon && selectedCoupon.id === pendingAction.couponId) {
        setSelectedCoupon({
          ...selectedCoupon,
          status: 'REDEEMED',
          redeemedAt: new Date().toISOString(),
        });
      }
      Alert.alert('Cupón Validado', 'El cupón quedó marcado como CANJEADO.');
    } else if (pendingAction.type === 'CANCEL') {
      const updated = coupons.map((c) =>
        c.id === pendingAction.couponId ? { ...c, status: 'CANCELLED' } : c
      );
      await persistCoupons(updated);
      if (selectedCoupon && selectedCoupon.id === pendingAction.couponId) {
        setSelectedCoupon({ ...selectedCoupon, status: 'CANCELLED' });
      }
      Alert.alert('Cupón Anulado', 'El cupón fue anulado correctamente.');
    } else if (pendingAction.type === 'SAVE_CONFIG') {
      const newCfg = {
        businessName: editBusinessName.trim() || 'MI COMERCIO',
        category: editCategory.trim() || 'Comercio General',
        phone: editPhone.trim(),
        address: editAddress.trim(),
        accentColor: editColor,
        pin: editPin.trim().length >= 4 ? editPin.trim() : '1234',
      };
      setConfig(newCfg);
      await AsyncStorage.setItem(STORAGE_CONFIG, JSON.stringify(newCfg));
      Alert.alert('Guardado', 'La configuración del comercio y el PIN fueron actualizados.');
    }

    setPendingAction(null);
  };

  const getEffectiveStatus = (coupon) => {
    if (coupon.status === 'REDEEMED') return 'REDEEMED';
    if (coupon.status === 'CANCELLED') return 'CANCELLED';
    if (new Date(coupon.expiresAt) < new Date()) return 'EXPIRED';
    return 'ACTIVE';
  };

  const filteredCoupons = coupons.filter((c) => {
    const eff = getEffectiveStatus(c);
    if (statusFilter !== 'ALL' && eff !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.code.toLowerCase().includes(q) ||
      c.clientName.toLowerCase().includes(q) ||
      (c.clientDni && c.clientDni.toLowerCase().includes(q))
    );
  });

  const activeCount = coupons.filter((c) => getEffectiveStatus(c) === 'ACTIVE').length;
  const redeemedCount = coupons.filter((c) => getEffectiveStatus(c) === 'REDEEMED').length;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={config.accentColor} />

      {/* Encabezado de marca */}
      <View style={[styles.topBar, { backgroundColor: config.accentColor }]}>
        <View>
          <Text style={styles.topBarTitle}>CUPONERA PRO</Text>
          <Text style={styles.topBarSub}>
            {config.businessName} • {activeCount} activos / {redeemedCount} canjeados
          </Text>
        </View>
        <View style={styles.brandBadge}>
          <Text style={styles.brandBadgeText}>EV</Text>
        </View>
      </View>

      {/* Navegación principal */}
      <View style={styles.navRow}>
        <TouchableOpacity
          style={[
            styles.navBtn,
            activeTab === 'create' && { borderBottomColor: config.accentColor, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('create')}
        >
          <Text
            style={[
              styles.navBtnText,
              activeTab === 'create' && { color: config.accentColor, fontWeight: 'bold' },
            ]}
          >
            + Emitir
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.navBtn,
            activeTab === 'list' && { borderBottomColor: config.accentColor, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('list')}
        >
          <Text
            style={[
              styles.navBtnText,
              activeTab === 'list' && { color: config.accentColor, fontWeight: 'bold' },
            ]}
          >
            Validar ({coupons.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.navBtn,
            activeTab === 'settings' && {
              borderBottomColor: config.accentColor,
              borderBottomWidth: 3,
            },
          ]}
          onPress={() => setActiveTab('settings')}
        >
          <Text
            style={[
              styles.navBtnText,
              activeTab === 'settings' && { color: config.accentColor, fontWeight: 'bold' },
            ]}
          >
            Comercio / PIN
          </Text>
        </TouchableOpacity>
      </View>

      {/* PESTAÑA 1: EMITIR CUPÓN */}
      {activeTab === 'create' && (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentPad}>
          <Text style={styles.sectionTitle}>Tipo de Beneficio</Text>
          <View style={styles.segmentRow}>
            {[
              { key: 'PERCENT', label: '% Descuento' },
              { key: 'AMOUNT', label: '$ Monto Fijo' },
              { key: 'GIFT', label: '🎁 Gift Card' },
            ].map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.segmentBtn,
                  couponType === item.key && {
                    backgroundColor: config.accentColor,
                    borderColor: config.accentColor,
                  },
                ]}
                onPress={() => setCouponType(item.key)}
              >
                <Text
                  style={[
                    styles.segmentText,
                    couponType === item.key && { color: '#FFFFFF', fontWeight: 'bold' },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>
            {couponType === 'PERCENT' ? 'Porcentaje de descuento (%)' : 'Valor en pesos ($)'}
          </Text>
          <TextInput
            style={styles.input}
            placeholder={couponType === 'PERCENT' ? 'Ej: 20' : 'Ej: 5000'}
            keyboardType="numeric"
            value={valueInput}
            onChangeText={setValueInput}
          />

          <Text style={styles.label}>Título de la promoción (opcional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Ej: PROMO CLIENTE VIP / REGALO CUMPLEAÑOS"
            value={titleInput}
            onChangeText={setTitleInput}
          />

          <Text style={styles.sectionTitle}>Datos del Beneficiario</Text>

          <Text style={styles.label}>Nombre y Apellido *</Text>
          <TextInput
            style={styles.input}
            placeholder="Ej: Juan Pérez"
            value={clientName}
            onChangeText={setClientName}
          />

          <View style={styles.twoCol}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.label}>DNI / Documento</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej: 30123456"
                keyboardType="numeric"
                value={clientDni}
                onChangeText={setClientDni}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Validez (días)</Text>
              <TextInput
                style={styles.input}
                placeholder="30"
                keyboardType="numeric"
                value={validDays}
                onChangeText={setValidDays}
              />
            </View>
          </View>

          <Text style={styles.label}>WhatsApp del cliente (con código de área, opcional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Ej: 5491122334455"
            keyboardType="phone-pad"
            value={clientPhone}
            onChangeText={setClientPhone}
          />

          <Text style={styles.label}>Condiciones o detalle (opcional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Ej: Válido abonando en efectivo o transferencia"
            value={notes}
            onChangeText={setNotes}
          />

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: config.accentColor }]}
            onPress={handleCreateCoupon}
          >
            <Text style={styles.primaryBtnText}>GENERAR CUPÓN / TICKET</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* PESTAÑA 2: VALIDAR Y LISTADO */}
      {activeTab === 'list' && (
        <View style={styles.content}>
          <View style={styles.searchBox}>
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar por código (CP-...), nombre o DNI..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
              {[
                { key: 'ALL', label: 'Todos' },
                { key: 'ACTIVE', label: 'Activos' },
                { key: 'REDEEMED', label: 'Canjeados' },
                { key: 'CANCELLED', label: 'Anulados' },
              ].map((f) => (
                <TouchableOpacity
                  key={f.key}
                  style={[
                    styles.filterChip,
                    statusFilter === f.key && {
                      backgroundColor: config.accentColor,
                      borderColor: config.accentColor,
                    },
                  ]}
                  onPress={() => setStatusFilter(f.key)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      statusFilter === f.key && { color: '#FFF', fontWeight: 'bold' },
                    ]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <ScrollView contentContainerStyle={styles.contentPad}>
            {filteredCoupons.length === 0 ? (
              <Text style={styles.emptyText}>No hay cupones para mostrar en esta vista.</Text>
            ) : (
              filteredCoupons.map((c) => {
                const eff = getEffectiveStatus(c);
                const badgeColor =
                  eff === 'ACTIVE'
                    ? '#059669'
                    : eff === 'REDEEMED'
                    ? '#2563EB'
                    : eff === 'EXPIRED'
                    ? '#D97706'
                    : '#DC2626';
                const badgeLabel =
                  eff === 'ACTIVE'
                    ? 'ACTIVO'
                    : eff === 'REDEEMED'
                    ? 'CANJEADO'
                    : eff === 'EXPIRED'
                    ? 'VENCIDO'
                    : 'ANULADO';

                return (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.couponCard}
                    onPress={() => setSelectedCoupon(c)}
                  >
                    <View style={styles.cardHeader}>
                      <Text style={[styles.cardCode, { color: config.accentColor }]}>{c.code}</Text>
                      <View style={[styles.statusBadge, { backgroundColor: badgeColor }]}>
                        <Text style={styles.statusBadgeText}>{badgeLabel}</Text>
                      </View>
                    </View>

                    <Text style={styles.cardBenefit}>{formatBenefitText(c)}</Text>
                    <Text style={styles.cardClient}>
                      Titular: {c.clientName} {c.clientDni ? `• DNI ${c.clientDni}` : ''}
                    </Text>
                    <Text style={styles.cardDate}>Vence: {formatDate(c.expiresAt)}</Text>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      )}

      {/* PESTAÑA 3: CONFIGURACIÓN DEL COMERCIO Y PIN */}
      {activeTab === 'settings' && (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentPad}>
          <Text style={styles.sectionTitle}>Datos del Comercio</Text>

          <Text style={styles.label}>Nombre del Comercio / Marca</Text>
          <TextInput
            style={styles.input}
            value={editBusinessName}
            onChangeText={setEditBusinessName}
          />

          <Text style={styles.label}>Rubro</Text>
          <TextInput style={styles.input} value={editCategory} onChangeText={setEditCategory} />

          <Text style={styles.label}>Teléfono / WhatsApp del local</Text>
          <TextInput
            style={styles.input}
            value={editPhone}
            onChangeText={setEditPhone}
            keyboardType="phone-pad"
          />

          <Text style={styles.label}>Dirección o Ciudad</Text>
          <TextInput style={styles.input} value={editAddress} onChangeText={setEditAddress} />

          <Text style={styles.sectionTitle}>Color de Marca</Text>
          <View style={styles.colorRow}>
            {COLOR_PALETTE.map((col) => (
              <TouchableOpacity
                key={col.hex}
                style={[
                  styles.colorDot,
                  { backgroundColor: col.hex },
                  editColor === col.hex && styles.colorDotSelected,
                ]}
                onPress={() => setEditColor(col.hex)}
              />
            ))}
          </View>

          <Text style={styles.sectionTitle}>Seguridad de Canje</Text>
          <Text style={styles.label}>PIN de Administrador (mínimo 4 dígitos)</Text>
          <TextInput
            style={styles.input}
            value={editPin}
            onChangeText={setEditPin}
            keyboardType="numeric"
            maxLength={6}
            secureTextEntry
          />

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: config.accentColor }]}
            onPress={() => requestPinForAction({ type: 'SAVE_CONFIG' })}
          >
            <Text style={styles.primaryBtnText}>GUARDAR CONFIGURACIÓN</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* MODAL VISTA PREVIA DEL TICKET + COMPARTIR / IMPRIMIR / CANJEAR */}
      <Modal visible={!!selectedCoupon} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {selectedCoupon && (
              <ScrollView>
                {/* Ticket capturable como imagen */}
                <ViewShot
                  ref={ticketRef}
                  options={{ format: 'png', quality: 1.0 }}
                  style={styles.ticketCaptureWrapper}
                >
                  <View style={[styles.ticketBox, { borderColor: config.accentColor }]}>
                    <View style={[styles.ticketHeader, { backgroundColor: config.accentColor }]}>
                      <Text style={styles.ticketBiz}>{config.businessName}</Text>
                      <Text style={styles.ticketCat}>{config.category}</Text>
                    </View>

                    <View style={styles.ticketBody}>
                      <Text style={styles.ticketTitle}>{selectedCoupon.title}</Text>
                      <Text style={[styles.ticketValue, { color: config.accentColor }]}>
                        {formatBenefitText(selectedCoupon)}
                      </Text>

                      <View style={styles.ticketCodeBox}>
                        <Text style={styles.ticketCodeText}>{selectedCoupon.code}</Text>
                      </View>

                      <View style={styles.ticketMeta}>
                        <Text style={styles.ticketMetaLine}>
                          <Text style={{ fontWeight: 'bold' }}>Titular: </Text>
                          {selectedCoupon.clientName}
                        </Text>
                        {selectedCoupon.clientDni ? (
                          <Text style={styles.ticketMetaLine}>
                            <Text style={{ fontWeight: 'bold' }}>DNI: </Text>
                            {selectedCoupon.clientDni}
                          </Text>
                        ) : null}
                        <Text style={styles.ticketMetaLine}>
                          <Text style={{ fontWeight: 'bold' }}>Válido hasta: </Text>
                          {formatDate(selectedCoupon.expiresAt)}
                        </Text>
                        {selectedCoupon.notes ? (
                          <Text style={styles.ticketMetaLine}>
                            <Text style={{ fontWeight: 'bold' }}>Condiciones: </Text>
                            {selectedCoupon.notes}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.ticketFooter}>
                      <Text style={styles.ticketFooterText}>
                        {config.address ? `${config.address} • ` : ''}
                        {config.phone || 'Presentar al momento de la compra'}
                      </Text>
                    </View>
                  </View>
                </ViewShot>

                {/* Botones de envío directo */}
                <View style={styles.actionGrid}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#16A34A' }]}
                    onPress={() => handleSendWhatsApp(selectedCoupon)}
                  >
                    <Text style={styles.actionBtnText}>WhatsApp</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#0284C7' }]}
                    onPress={() => handleSendTelegram(selectedCoupon)}
                  >
                    <Text style={styles.actionBtnText}>Telegram</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.actionGrid}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#4B5563' }]}
                    onPress={handleShareTicketImage}
                  >
                    <Text style={styles.actionBtnText}>Enviar Imagen</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#374151' }]}
                    onPress={handleDownloadTicketImage}
                  >
                    <Text style={styles.actionBtnText}>Bajar PNG</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#111827' }]}
                    onPress={() => handlePrintOrPdf(selectedCoupon)}
                  >
                    <Text style={styles.actionBtnText}>Imprimir / PDF</Text>
                  </TouchableOpacity>
                </View>

                {/* Botones de validación con PIN */}
                {getEffectiveStatus(selectedCoupon) === 'ACTIVE' && (
                  <View style={styles.actionGrid}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: config.accentColor }]}
                      onPress={() =>
                        requestPinForAction({ type: 'REDEEM', couponId: selectedCoupon.id })
                      }
                    >
                      <Text style={styles.actionBtnText}>✓ Validar Canje (PIN)</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}
                      onPress={() =>
                        requestPinForAction({ type: 'CANCEL', couponId: selectedCoupon.id })
                      }
                    >
                      <Text style={styles.actionBtnText}>✕ Anular</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.closeModalBtn}
                  onPress={() => setSelectedCoupon(null)}
                >
                  <Text style={styles.closeModalText}>Cerrar Vista</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* MODAL DE CONFIRMACIÓN POR PIN */}
      <Modal visible={pinModalVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.pinBox}>
            <Text style={styles.pinTitle}>Seguridad de Comercio</Text>
            <Text style={styles.pinSub}>Ingresá tu PIN para autorizar esta operación</Text>
            <TextInput
              style={styles.pinInput}
              placeholder="••••"
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
              value={pinInput}
              onChangeText={setPinInput}
              autoFocus
            />
            <View style={styles.actionGrid}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#6B7280' }]}
                onPress={() => setPinModalVisible(false)}
              >
                <Text style={styles.actionBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: config.accentColor }]}
                onPress={confirmPinAction}
              >
                <Text style={styles.actionBtnText}>Confirmar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  topBar: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topBarTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  topBarSub: {
    color: '#E5E7EB',
    fontSize: 12,
    marginTop: 2,
  },
  brandBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  brandBadgeText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  navRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  navBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  navBtnText: {
    fontSize: 14,
    color: '#4B5563',
  },
  content: {
    flex: 1,
  },
  contentPad: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 12,
    marginBottom: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111827',
  },
  twoCol: {
    flexDirection: 'row',
  },
  segmentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 3,
    backgroundColor: '#FFFFFF',
  },
  segmentText: {
    fontSize: 13,
    color: '#374151',
  },
  primaryBtn: {
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
    letterSpacing: 0.5,
  },
  searchBox: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  searchInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    marginRight: 8,
    backgroundColor: '#FFFFFF',
  },
  filterChipText: {
    fontSize: 12,
    color: '#374151',
  },
  emptyText: {
    textAlign: 'center',
    color: '#6B7280',
    marginTop: 40,
    fontSize: 14,
  },
  couponCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardCode: {
    fontSize: 15,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  cardBenefit: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#111827',
    marginVertical: 4,
  },
  cardClient: {
    fontSize: 13,
    color: '#374151',
  },
  cardDate: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  colorRow: {
    flexDirection: 'row',
    marginVertical: 8,
  },
  colorDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: 12,
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#111827',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 16,
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    maxHeight: '92%',
  },
  ticketCaptureWrapper: {
    backgroundColor: '#FFFFFF',
    padding: 4,
  },
  ticketBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  ticketHeader: {
    padding: 14,
    alignItems: 'center',
  },
  ticketBiz: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  ticketCat: {
    color: '#F3F4F6',
    fontSize: 12,
    marginTop: 2,
  },
  ticketBody: {
    padding: 16,
    alignItems: 'center',
  },
  ticketTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#6B7280',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  ticketValue: {
    fontSize: 34,
    fontWeight: 'bold',
    marginVertical: 8,
  },
  ticketCodeBox: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    marginVertical: 6,
  },
  ticketCodeText: {
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 2,
    color: '#111827',
  },
  ticketMeta: {
    width: '100%',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  ticketMetaLine: {
    fontSize: 13,
    color: '#374151',
    marginBottom: 3,
  },
  ticketFooter: {
    backgroundColor: '#F9FAFB',
    padding: 10,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  ticketFooterText: {
    fontSize: 11,
    color: '#6B7280',
  },
  actionGrid: {
    flexDirection: 'row',
    marginTop: 10,
    justifyContent: 'space-between',
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 3,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 12,
  },
  closeModalBtn: {
    marginTop: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  closeModalText: {
    color: '#4B5563',
    fontWeight: 'bold',
    fontSize: 14,
  },
  pinBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
  },
  pinTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#111827',
    textAlign: 'center',
  },
  pinSub: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  pinInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    fontSize: 22,
    textAlign: 'center',
    paddingVertical: 10,
    letterSpacing: 8,
    marginBottom: 8,
  },
});

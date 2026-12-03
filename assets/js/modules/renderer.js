/**
 * ==============================================================================
 * MODULE DE RENDU UI (LOGEMENTS, GUIDES, VIDÉOS, LISTE & RECHERCHE)
 * Conciergerie Carré d'Hôtes - Portail Voyageurs
 * ==============================================================================
 */

import { AppState } from './state.js';
import { Utils } from './utils.js';
import { I18n } from './i18n.js';
import { ScrollManager } from './scroll.js';
import { Router, BASE_PATH } from './router.js';
import { ModalManager } from './modals.js';
import { PdfViewer } from './pdf-viewer.js';

// 8. RENDU DE L'INTERFACE UTILISATEUR (UI RENDERERS)
// -----------------------------------------------------------------------------
export const PropertyRenderer = {
    render(prop, videos, route, reservation = null) {
        AppState.currentProperty = prop;
        AppState.currentVideos = videos || [];
        AppState.currentReservation = reservation;
        if (prop && prop.slug) {
            AppState.currentSlug = prop.slug;
        }

        // Mise à jour dynamique du manifeste PWA & des métadonnées pour ce logement spécifique
        const manifestLink = document.getElementById('app-manifest-link');
        if (manifestLink && prop.slug) {
            manifestLink.href = `${BASE_PATH}manifest.php?slug=${encodeURIComponent(prop.slug)}`;
        }
        const appleTitleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
        if (appleTitleMeta && prop.name) {
            appleTitleMeta.setAttribute('content', prop.name);
        }
        const canonicalLink = document.getElementById('app-canonical-link');
        if (canonicalLink) {
            if (reservation && reservation.id) {
                canonicalLink.href = `${BASE_PATH}reservation/${encodeURIComponent(reservation.id)}`;
            } else if (prop.slug) {
                canonicalLink.href = `${BASE_PATH}${encodeURIComponent(prop.slug)}`;
            }
        }
        if (prop && prop.slug) {
            try { localStorage.setItem('cdh_saved_property', prop.slug); } catch(e) {}
        }

        // Personnalisation des titres d'accueil et de la carte réservation VIP
        this.updateHeroAndWelcomeTitles();
        this.renderReservationCard(reservation);

        // Bloc Wi-Fi & Animation en cascade décalée des cartes principales
        const resCard = document.getElementById('card-reservation-active');
        const guideCard = document.getElementById('card-guide-active');
        const parkingCard = document.getElementById('card-parking-active');
        const wifiCard = document.getElementById('prop-wifi-card');
        const bookingCard = document.getElementById('card-booking-active');
        const reviewCard = document.getElementById('card-review-active');
        const socialCard = document.getElementById('card-social-active');
        const contactCard = document.getElementById('card-contact-active');
        const infoGrid = document.getElementById('info-cards-grid');

        if (guideCard) {
            guideCard.classList.add('cascade-item');
            guideCard.style.animationDelay = '0.04s';
        }

        const hasParking = prop.parking && (prop.parking.general || (prop.parking.locations && prop.parking.locations.all && prop.parking.locations.all.length > 0));
        if (hasParking) {
            if (parkingCard) {
                parkingCard.classList.remove('hidden');
                parkingCard.classList.add('cascade-item');
                parkingCard.style.animationDelay = '0.08s';
            }
            this.renderParkingContent(prop.parking);
        } else {
            if (parkingCard) {
                parkingCard.classList.add('hidden');
            }
        }

        if (prop.wifi_ssid) {
            const modalSsid = document.getElementById('wifi-modal-ssid');
            const modalPwd = document.getElementById('wifi-modal-password');
            if (modalSsid) modalSsid.textContent = prop.wifi_ssid;
            if (modalPwd) modalPwd.textContent = prop.wifi_password || '—';

            if (wifiCard) {
                wifiCard.classList.remove('hidden');
                wifiCard.classList.add('cascade-item');
                wifiCard.style.animationDelay = hasParking ? '0.12s' : '0.08s';
            }
        } else {
            if (wifiCard) {
                wifiCard.classList.add('hidden');
            }
        }

        if (bookingCard) {
            bookingCard.classList.add('cascade-item');
            bookingCard.style.animationDelay = '0.16s';
        }
        if (reviewCard) {
            reviewCard.classList.add('cascade-item');
            reviewCard.style.animationDelay = '0.20s';
        }
        if (socialCard) {
            socialCard.classList.add('cascade-item');
            socialCard.style.animationDelay = '0.24s';
        }
        if (contactCard) {
            contactCard.classList.add('cascade-item');
            contactCard.style.animationDelay = '0.28s';
        }

        if (infoGrid) {
            infoGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 max-w-3xl mx-auto';
        }

        // Mise à jour de la carte du livret et des éléments dépendant de la langue
        this.updateLanguageContent();

        // Onglets et Vidéos : affichés uniquement si le logement possède au moins une vidéo
        const tabsContainer = document.getElementById('property-tabs-container');
        if (AppState.currentVideos && AppState.currentVideos.length > 0) {
            if (tabsContainer) tabsContainer.classList.remove('hidden');
            const badgeCountEl = document.getElementById('videos-badge-count');
            if (badgeCountEl) {
                badgeCountEl.textContent = AppState.currentVideos.length;
            }
            this.renderVideos(AppState.currentVideos);

            const targetTab = route.section === 'videos' ? 'videos' : 'guides';
            this.switchTab(targetTab);
        } else {
            if (tabsContainer) tabsContainer.classList.add('hidden');
            this.switchTab('guides');
        }

        document.getElementById('view-property').classList.remove('hidden');
        ScrollManager.updateTopbarHeight();
        ScrollManager.resetToTop();
        requestAnimationFrame(() => {
            ScrollManager.resetToTop();
            ScrollManager.updatePageScrollState();
        });
        setTimeout(() => {
            ScrollManager.resetToTop();
            ScrollManager.updatePageScrollState();
        }, 50);

        // Traitement des deep-links dans l'URL
        if (route.subSection === 'pdf-fr') {
            I18n.setLanguage('fr');
            ModalManager.openPdf('fr', false);
        } else if (route.subSection === 'pdf-en') {
            I18n.setLanguage('en');
            ModalManager.openPdf('en', false);
        } else if (route.section === 'videos' && route.subSection) {
            const targetSlug = route.subSection.toLowerCase();
            const foundVideo = AppState.currentVideos.find(v => {
                const vSlug = Utils.getVideoSlug(v).toLowerCase();
                return vSlug === targetSlug || String(v.id) === targetSlug.replace('video-', '');
            });
            if (foundVideo) {
                ModalManager.openVideo(foundVideo, false);
            }
        }

        // Préchargement immédiat et échelonné en arrière-plan : livret PDF en amont, moteur de réservation, puis langue alternative
        const targetLang = I18n.currentLang || 'fr';
        if (route.subSection !== 'pdf-fr' && route.subSection !== 'pdf-en') {
            PdfViewer.preload(prop.slug, targetLang);

            setTimeout(() => {
                ModalManager.preloadBooking();
            }, 200);

            setTimeout(() => {
                PdfViewer.preloadAlternateLang(prop.slug, targetLang);
            }, 800);
        } else {
            setTimeout(() => {
                ModalManager.preloadBooking();
            }, 500);
        }
    },

    formatShortReservationDate(isoDate, lang = 'fr') {
        if (!isoDate) return '—';
        try {
            const parts = isoDate.split('-');
            if (parts.length === 3) {
                const date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                const locale = lang === 'en' ? 'en-US' : 'fr-FR';
                const options = { day: 'numeric', month: 'short' };
                return date.toLocaleDateString(locale, options);
            }
        } catch(e) {}
        return isoDate;
    },

    formatReservationDate(isoDate, lang = 'fr') {
        if (!isoDate) return '—';
        try {
            const parts = isoDate.split('-');
            if (parts.length === 3) {
                const date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                const locale = lang === 'en' ? 'en-US' : 'fr-FR';
                const options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
                const formatted = date.toLocaleDateString(locale, options);
                return formatted.charAt(0).toUpperCase() + formatted.slice(1);
            }
        } catch(e) {}
        return isoDate;
    },

    updateHeroAndWelcomeTitles() {
        if (!AppState.currentProperty) return;
        const prop = AppState.currentProperty;
        const res = AppState.currentReservation;
        const isEn = I18n.currentLang === 'en';
        const portalLabel = isEn ? 'Guest Portal' : 'Portail Voyageurs';

        const greetingEl = document.getElementById('prop-vip-greeting');
        const subWelcomeEl = document.getElementById('prop-vip-welcome-sub');
        const propNameEl = document.getElementById('prop-name');
        const propSubEl = document.getElementById('prop-subtitle');
        const welcomeTitleEl = document.getElementById('prop-welcome-title');
        const welcomeSubtitleEl = document.getElementById('prop-welcome-subtitle');

        if (res && res.guest_first_name) {
            const firstName = Utils.escapeHtml(res.guest_first_name);
            const prefix = I18n.t('vip_welcome_prefix');
            if (greetingEl) {
                greetingEl.textContent = `${prefix} ${firstName}`;
                greetingEl.classList.remove('hidden');
            }
            if (propNameEl) {
                propNameEl.textContent = prop.name;
            }
            if (subWelcomeEl) {
                subWelcomeEl.textContent = I18n.t('vip_welcome_subtitle');
                subWelcomeEl.classList.remove('hidden');
            }
            if (propSubEl) {
                propSubEl.textContent = `${I18n.t('hero_badge_vip')} • ${firstName}`;
            }
            if (welcomeTitleEl) {
                welcomeTitleEl.textContent = isEn 
                    ? `Welcome Guide • ${firstName}'s Stay` 
                    : `Guide de bienvenue • Séjour de ${firstName}`;
            }
            if (welcomeSubtitleEl) {
                welcomeSubtitleEl.textContent = I18n.t('welcome_subtitle');
            }
            document.title = `${firstName} • ${prop.name} - ${portalLabel} | Carré d'Hôtes`;
        } else {
            if (greetingEl) {
                greetingEl.textContent = '';
                greetingEl.classList.add('hidden');
            }
            if (propNameEl) {
                propNameEl.textContent = prop.name;
            }
            if (subWelcomeEl) {
                subWelcomeEl.textContent = '';
                subWelcomeEl.classList.add('hidden');
            }
            if (propSubEl) {
                propSubEl.textContent = I18n.t('hero_badge');
            }
            if (welcomeTitleEl) {
                welcomeTitleEl.textContent = I18n.t('welcome_title');
            }
            if (welcomeSubtitleEl) {
                welcomeSubtitleEl.textContent = I18n.t('welcome_subtitle');
            }
            document.title = `${prop.name} - ${portalLabel} | Carré d'Hôtes`;
        }
    },

    renderReservationCard(res) {
        const card = document.getElementById('card-reservation-active');
        if (!card) return;

        if (!res) {
            card.classList.add('hidden');
            return;
        }

        card.classList.remove('hidden');
        card.classList.add('cascade-item');
        card.style.animationDelay = '0.02s';

        const isEn = I18n.currentLang === 'en';
        const prop = AppState.currentProperty;

        // --- 1. CARTE COMPACTE (GRILLE PRINCIPALE) ---
        // Plateforme
        const platformEl = document.getElementById('res-card-platform');
        if (platformEl) {
            if (res.platform_name) {
                platformEl.textContent = res.platform_name;
                platformEl.classList.remove('hidden');
                platformEl.classList.add('hidden', 'sm:inline-flex');
            } else {
                platformEl.classList.add('hidden');
                platformEl.classList.remove('sm:inline-flex');
            }
        }

        // Statut
        const statusEl = document.getElementById('res-card-status');
        if (statusEl) {
            statusEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true"></span><span>${I18n.t('reservation_card_badge_confirmed')}</span>`;
        }

        // Dates courtes pour les puces compactes
        const chipCheckinEl = document.getElementById('res-chip-checkin');
        const chipCheckoutEl = document.getElementById('res-chip-checkout');
        if (chipCheckinEl) chipCheckinEl.textContent = this.formatShortReservationDate(res.checkin, I18n.currentLang);
        if (chipCheckoutEl) chipCheckoutEl.textContent = this.formatShortReservationDate(res.checkout, I18n.currentLang);

        // Nuits & Voyageurs pour la carte compacte
        const nightsCount = parseInt(res.nights, 10) || 1;
        const nightLabel = nightsCount > 1 ? I18n.t('reservation_card_nights_plural') : I18n.t('reservation_card_nights_single');
        const chipNightsEl = document.getElementById('res-chip-nights');
        if (chipNightsEl) chipNightsEl.textContent = `${nightsCount} ${nightLabel}`;

        const guestsTotal = parseInt(res.guests_count, 10) || (parseInt(res.adults_count, 10) + parseInt(res.children_count, 10)) || 1;
        const guestLabel = guestsTotal > 1 ? I18n.t('reservation_card_guests_plural') : I18n.t('reservation_card_guests_single');
        const chipGuestsEl = document.getElementById('res-chip-guests');
        if (chipGuestsEl) chipGuestsEl.textContent = `${guestsTotal} ${guestLabel}`;

        // --- 2. MODALE DÉTAILLÉE DE RÉSERVATION ---
        const modalGuestName = document.getElementById('res-modal-guest-name');
        if (modalGuestName) {
            const guestName = [res.guest_first_name, res.guest_last_name].filter(Boolean).join(' ');
            modalGuestName.textContent = guestName ? `${isEn ? 'Welcome' : 'Bienvenue'} ${guestName}` : (isEn ? 'Welcome' : 'Bienvenue');
        }

        const modalPropName = document.getElementById('res-modal-prop-name');
        if (modalPropName && prop) {
            modalPropName.textContent = prop.name || '';
        }

        const modalRefId = document.getElementById('res-modal-ref-id');
        if (modalRefId) {
            modalRefId.textContent = `#${res.id || '—'}`;
        }

        const modalPlatformBadge = document.getElementById('res-modal-platform-badge');
        if (modalPlatformBadge) {
            if (res.platform_name) {
                modalPlatformBadge.textContent = res.platform_name;
                modalPlatformBadge.classList.remove('hidden');
            } else {
                modalPlatformBadge.classList.add('hidden');
            }
        }

        const modalStatusBadge = document.getElementById('res-modal-status-badge');
        if (modalStatusBadge) {
            modalStatusBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true"></span><span>${I18n.t('reservation_card_badge_confirmed')}</span>`;
        }

        // Dates et heures complètes dans la modale
        const modalCheckinDate = document.getElementById('res-modal-checkin-date');
        const modalCheckinTime = document.getElementById('res-modal-checkin-time');
        const modalCheckoutDate = document.getElementById('res-modal-checkout-date');
        const modalCheckoutTime = document.getElementById('res-modal-checkout-time');

        if (modalCheckinDate) modalCheckinDate.textContent = this.formatReservationDate(res.checkin, I18n.currentLang);
        if (modalCheckinTime) modalCheckinTime.textContent = `${I18n.t('reservation_card_checkin_time_prefix')} ${res.checkin_time || '15:00'}`;

        if (modalCheckoutDate) modalCheckoutDate.textContent = this.formatReservationDate(res.checkout, I18n.currentLang);
        if (modalCheckoutTime) modalCheckoutTime.textContent = `${I18n.t('reservation_card_checkout_time_prefix')} ${res.checkout_time || '10:00'}`;

        const modalNights = document.getElementById('res-modal-nights');
        if (modalNights) modalNights.textContent = `${nightsCount} ${nightLabel}`;

        const modalGuestsCount = document.getElementById('res-modal-guests-count');
        const modalGuestsDetail = document.getElementById('res-modal-guests-detail');
        if (modalGuestsCount) modalGuestsCount.textContent = `${guestsTotal} ${guestLabel}`;

        if (modalGuestsDetail) {
            const adults = parseInt(res.adults_count, 10) || 0;
            const children = parseInt(res.children_count, 10) || 0;
            if (adults > 0) {
                let detail = `${adults} ${I18n.t('reservation_card_adults')}`;
                if (children > 0) {
                    detail += `, ${children} ${I18n.t('reservation_card_children')}`;
                }
                modalGuestsDetail.textContent = detail;
                modalGuestsDetail.classList.remove('hidden');
            } else {
                modalGuestsDetail.classList.add('hidden');
            }
        }

        // Adresse du logement & Bouton itinéraire Maps & Aperçu Carte 2D
        const modalAddressBlock = document.getElementById('res-modal-address-block');
        const modalAddressText = document.getElementById('res-modal-address-text');
        const modalMapsBtn = document.getElementById('res-modal-maps-btn');

        if (prop && (prop.address || prop.name)) {
            const addrString = prop.address || prop.name;
            if (modalAddressText) modalAddressText.textContent = addrString;
            if (modalMapsBtn) {
                const coords = this.getPropertyCoordinates(prop);
                const mapsQuery = encodeURIComponent(prop.address ? prop.address : `${coords.lat},${coords.lng}`);
                modalMapsBtn.href = `https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`;
            }
            if (modalAddressBlock) modalAddressBlock.classList.remove('hidden');
            this.renderReservationMap(prop);
        } else if (modalAddressBlock) {
            modalAddressBlock.classList.add('hidden');
        }
    },

    _resMap: null,
    _resMarker: null,
    _currentMapSlug: null,

    _parkingMap: null,
    _parkingMarkersGroup: null,
    _parkingPropMarker: null,
    _currentParkingSlug: null,
    _currentParkingLang: null,

    centerMapOnPopup(map, popupOrLatLng, fallbackLatLng = null) {
        if (!map) return;
        try {
            const isPopup = popupOrLatLng && (typeof popupOrLatLng.getElement === 'function' || popupOrLatLng._container);
            const popup = isPopup ? popupOrLatLng : null;
            const latlng = isPopup ? (fallbackLatLng || (popup._source ? popup._source.getLatLng() : popup.getLatLng())) : popupOrLatLng;

            requestAnimationFrame(() => {
                const mapContainer = typeof map.getContainer === 'function' ? map.getContainer() : null;
                const popupEl = popup ? (typeof popup.getElement === 'function' ? popup.getElement() : popup._container) : null;

                if (mapContainer && popupEl) {
                    const wrapperEl = popupEl.querySelector('.leaflet-popup-content-wrapper') || popupEl;
                    const mapRect = mapContainer.getBoundingClientRect();
                    const popupRect = wrapperEl.getBoundingClientRect();

                    if (mapRect.width > 0 && mapRect.height > 0 && popupRect.width > 0 && popupRect.height > 0) {
                        const mapCenterX = mapRect.left + (mapRect.width / 2);
                        const mapCenterY = mapRect.top + (mapRect.height / 2);
                        const popupCenterX = popupRect.left + (popupRect.width / 2);
                        const popupCenterY = popupRect.top + (popupRect.height / 2);

                        const diffX = Math.round(popupCenterX - mapCenterX);
                        const diffY = Math.round(popupCenterY - mapCenterY);

                        if (Math.abs(diffX) > 1 || Math.abs(diffY) > 1) {
                            map.panBy([diffX, diffY], { animate: true, duration: 0.35 });
                        }
                        return;
                    }
                }

                // Fallback si éléments DOM non mesurables
                if (latlng) {
                    const zoom = map.getZoom();
                    const point = map.project(latlng, zoom);
                    const targetPoint = point.subtract([0, 75]);
                    const targetLatLng = map.unproject(targetPoint, zoom);
                    map.panTo(targetLatLng, { animate: true, duration: 0.35 });
                }
            });
        } catch (e) {
            console.warn('[PropertyRenderer] Erreur recentrage popup :', e);
        }
    },

    PROPERTY_COORDINATES: {
        'marietton-cosy': { lat: 45.77526, lng: 4.80609 },
        'chez-denise-studio-cosy': { lat: 45.75971, lng: 4.87250 },
        'cosy-et-design': { lat: 45.77388, lng: 4.86113 },
        'studio-cosy-de-mel': { lat: 45.76683, lng: 4.89461 },
        'studio-cosy-mel': { lat: 45.76683, lng: 4.89461 },
        'studio-cosy-de-paul': { lat: 45.76683, lng: 4.89461 },
        'studio-cosy-paul': { lat: 45.76683, lng: 4.89461 },
        'latelier-cosy-felix': { lat: 45.75472, lng: 4.86886 },
        'atelier-cosy-felix': { lat: 45.75472, lng: 4.86886 },
        'l-atelier-cosy-felix': { lat: 45.75472, lng: 4.86886 },
        'berthelot-design': { lat: 45.73788, lng: 4.86507 },
        'bataille': { lat: 45.73743, lng: 4.87495 },
        'maisonnette-en-jouhet': { lat: 45.73300, lng: 4.85907 },
        'loft-cosy-annonay': { lat: 45.24150, lng: 4.67100 },
        'villa-soleil-printemps': { lat: 45.77809, lng: 4.98924 }
    },

    PARKING_COORDINATES: {
        '3 rue lionel-terray': { lat: 45.73059, lng: 4.88944 },
        'mermoz-pinel': { lat: 45.73059, lng: 4.88944 },
        '419 cours emile-zola': { lat: 45.76578, lng: 4.89986 },
        'laurent bonnevay': { lat: 45.76578, lng: 4.89986 },
        '3 rue maurice-moissonnier': { lat: 45.76010, lng: 4.92192 },
        'la soie': { lat: 45.76010, lng: 4.92192 },
        '62 boulevard niels-bohr': { lat: 45.78666, lng: 4.88059 },
        'feyssine': { lat: 45.78666, lng: 4.88059 },
        'rue de la pepiniere royale': { lat: 45.76681, lng: 4.80319 },
        'gorge de loup': { lat: 45.76681, lng: 4.80319 },
        '53 rue de saint-cyr': { lat: 45.78350, lng: 4.80768 },
        'vaise 2': { lat: 45.78350, lng: 4.80768 },
        '10 rue de la gare': { lat: 45.77112, lng: 5.00079 },
        'meyzieu gare': { lat: 45.77112, lng: 5.00079 },
        'rue de la gare, lyon': { lat: 45.77887, lng: 4.80083 },
        '17 rue de la rosiere': { lat: 45.73852, lng: 4.86399 },
        '87 rue villon': { lat: 45.73885, lng: 4.86305 },
        'paul-cazeneuve': { lat: 45.73445, lng: 4.86327 },
        'maryse-bastie': { lat: 45.73314, lng: 4.87397 },
        'bataille': { lat: 45.73611, lng: 4.88549 },
        'jacqueline-auriol': { lat: 45.73591, lng: 4.87535 },
        'jean-d\'esparnet': { lat: 45.73534, lng: 4.87778 },
        'desparmet': { lat: 45.73534, lng: 4.87778 },
        'professeur-morat': { lat: 45.73510, lng: 4.87650 },
        'thomas-blanchet': { lat: 45.73678, lng: 4.88238 },
        '82 rue feuillat': { lat: 45.74425, lng: 4.87444 },
        'jules verne': { lat: 45.75047, lng: 4.87732 },
        'bonnefond': { lat: 45.74914, lng: 4.87889 },
        'acacias': { lat: 45.75187, lng: 4.88007 },
        '15 rue du dauphine': { lat: 45.75035, lng: 4.86462 },
        '29 rue danton': { lat: 45.75400, lng: 4.85753 },
        'rue de l\'est': { lat: 45.75218, lng: 4.87819 },
        '39 rue de la cite': { lat: 45.75937, lng: 4.87265 },
        '34 rue jeanne-hachette': { lat: 45.75215, lng: 4.86413 },
        'general-dayan': { lat: 45.77331, lng: 4.86108 },
        'louis-malle': { lat: 45.77335, lng: 4.86044 },
        'louis-guerin': { lat: 45.77699, lng: 4.86022 },
        'inkermann': { lat: 45.77034, lng: 4.86564 },
        'jules-ferry': { lat: 45.76721, lng: 4.85941 },
        '94 rue ney': { lat: 45.76513, lng: 4.85592 },
        'bourgogne': { lat: 45.77799, lng: 4.80299 },
        'gare de vaise': { lat: 45.77878, lng: 4.80065 },
        'laure-diebold': { lat: 45.77812, lng: 4.80013 },
        'saint-simon': { lat: 45.77877, lng: 4.79842 },
        'berjon': { lat: 45.77724, lng: 4.79917 },
        'vanderpol': { lat: 45.77248, lng: 4.80815 },
        '31 rue tissot': { lat: 45.77500, lng: 4.80141 },
        '305 cours emile-zola': { lat: 45.76715, lng: 4.89363 },
        'pierre-cacard': { lat: 45.76598, lng: 4.89305 },
        'docteur-rollet': { lat: 45.76750, lng: 4.89120 },
        'auguste-blanqui': { lat: 45.76122, lng: 4.88476 },
        '51 rue racine': { lat: 45.76606, lng: 4.87924 },
        '30 rue flachet': { lat: 45.76919, lng: 4.88976 },
        '2 rue victor-subit': { lat: 45.76627, lng: 4.89543 },
        '82 avenue du carreau': { lat: 45.77809, lng: 4.98924 },
        'avenue du carreau': { lat: 45.77809, lng: 4.98924 },
        'chemin de pommier': { lat: 45.77530, lng: 4.99137 },
        'pierre-brossolette': { lat: 45.77041, lng: 4.99398 }
    },

    getPropertyCoordinates(prop) {
        if (!prop) return { lat: 45.7640, lng: 4.8357 };

        // Coordonnées directes si déjà renseignées
        if (prop.latitude && prop.longitude) {
            return { lat: parseFloat(prop.latitude), lng: parseFloat(prop.longitude) };
        }
        if (prop.lat && prop.lng) {
            return { lat: parseFloat(prop.lat), lng: parseFloat(prop.lng) };
        }

        const slug = (prop.slug || '').toLowerCase().trim();
        if (this.PROPERTY_COORDINATES[slug]) {
            return this.PROPERTY_COORDINATES[slug];
        }
        for (const [key, coords] of Object.entries(this.PROPERTY_COORDINATES)) {
            if (slug.includes(key) || key.includes(slug)) {
                return coords;
            }
        }

        // Si l'adresse du logement correspond à un lieu connu dans PARKING_COORDINATES
        if (prop.address) {
            const raw = prop.address.toLowerCase();
            const address = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            for (const [key, coords] of Object.entries(this.PARKING_COORDINATES)) {
                const cleanKey = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                if (address.includes(cleanKey) || cleanKey.includes(address.trim())) {
                    return coords;
                }
            }
        }

        return { lat: 45.7640, lng: 4.8357 };
    },

    getParkingCoordinates(loc, prop) {
        if (!loc) return this.getPropertyCoordinates(prop);

        if (loc.latitude && loc.longitude) {
            return { lat: parseFloat(loc.latitude), lng: parseFloat(loc.longitude) };
        }
        if (loc.lat && loc.lng) {
            return { lat: parseFloat(loc.lat), lng: parseFloat(loc.lng) };
        }

        const raw = ((loc.address || '') + ' ' + (loc.name_fr || '') + ' ' + (loc.name_en || '')).toLowerCase();
        const address = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

        for (const [key, coords] of Object.entries(this.PARKING_COORDINATES)) {
            const cleanKey = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            if (address.includes(cleanKey) || cleanKey.includes(address.trim())) {
                return coords;
            }
        }

        // Fallback déterministe à proximité du logement (légère dispersion naturelle)
        const baseCoords = this.getPropertyCoordinates(prop);
        const hash = ((loc.id || 1) * 19 + (loc.name_fr ? loc.name_fr.length : 5)) % 100;
        const offsetLat = ((hash % 10) - 5) * 0.0006;
        const offsetLng = ((Math.floor(hash / 10) % 10) - 5) * 0.0008;

        return {
            lat: parseFloat((baseCoords.lat + offsetLat).toFixed(5)),
            lng: parseFloat((baseCoords.lng + offsetLng).toFixed(5))
        };
    },

    renderReservationMap(prop) {
        const mapContainer = document.getElementById('res-modal-map');
        if (!mapContainer) return;

        if (typeof window.L === 'undefined') {
            const checkTimer = setInterval(() => {
                if (typeof window.L !== 'undefined') {
                    clearInterval(checkTimer);
                    this.renderReservationMap(prop);
                }
            }, 60);
            setTimeout(() => clearInterval(checkTimer), 4000);
            return;
        }

        const coords = this.getPropertyCoordinates(prop);
        const propSlug = prop ? prop.slug : '';
        const isEn = I18n.currentLang === 'en';

        const resPopup = `
            <div class="cdh-map-popup">
                <span class="cdh-popup-badge cdh-popup-badge-gold">✦ ${isEn ? 'Your Accommodation' : 'Votre hébergement'}</span>
                <h4 class="cdh-popup-title">${Utils.escapeHtml(prop ? prop.name : '')}</h4>
                ${prop && prop.address ? `<p class="cdh-popup-addr">📍 <span>${Utils.escapeHtml(prop.address)}</span></p>` : ''}
            </div>
        `;

        // Si la carte Leaflet existe déjà
        if (this._resMap) {
            if (this._resMarker) {
                this._resMarker.setLatLng([coords.lat, coords.lng]);
                this._resMarker.setPopupContent(resPopup);
            }
            if (this._currentMapSlug !== propSlug) {
                this._currentMapSlug = propSlug;
                this._resMap.setView([coords.lat, coords.lng], 16, { animate: false });
            }
            this.resetReservationMapView(prop);
            return;
        }

        try {
            this._currentMapSlug = propSlug;

            const map = L.map('res-modal-map', {
                center: [coords.lat, coords.lng],
                zoom: 16,
                minZoom: 11,
                maxZoom: 19,
                zoomControl: true,
                attributionControl: false,
                scrollWheelZoom: false,
                touchZoom: true
            });

            // Fond de carte OpenStreetMap standard (100% ouvert, libre, gratuit, zéro clé API, zéro restriction adblocker)
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '&copy; OpenStreetMap contributors'
            }).addTo(map);

            // Centrage automatique au clic sur un marqueur
            map.on('popupopen', (e) => {
                if (e.popup) this.centerMapOnPopup(map, e.popup);
            });

            // Marqueur doré Carré d'Hôtes avec douce onde de pulsation
            const customIcon = L.divIcon({
                className: 'cdh-leaflet-marker',
                html: `
                    <div style="position: relative; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;">
                        <span style="position: absolute; width: 34px; height: 34px; border-radius: 9999px; background: rgba(184, 153, 90, 0.4); animation: ping 2.4s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
                        <div style="position: relative; width: 32px; height: 32px; border-radius: 9999px; background: linear-gradient(135deg, #c5a869 0%, #b8995a 100%); border: 2.5px solid #ffffff; box-shadow: 0 4px 14px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; color: white;">
                            <svg style="width: 16px; height: 16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                                <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                                <polyline points="9 22 9 12 15 12 15 22"/>
                            </svg>
                        </div>
                    </div>
                `,
                iconSize: [40, 40],
                iconAnchor: [20, 20]
            });

            this._resMarker = L.marker([coords.lat, coords.lng], { icon: customIcon }).addTo(map);
            this._resMarker.bindPopup(resPopup, { autoPan: false, closeButton: true });
            this._resMap = map;

            this.resetReservationMapView(prop);
        } catch(err) {
            console.warn('[PropertyRenderer] Erreur carte Leaflet :', err);
        }
    },

    invalidateReservationMap() {
        this.resetReservationMapView(AppState.currentProperty);
    },

    resetReservationMapView(prop) {
        if (!this._resMap) return;
        try {
            this._resMap.closePopup();
            this._resMap.invalidateSize(true);
            const p = prop || AppState.currentProperty;
            if (p) {
                const coords = this.getPropertyCoordinates(p);
                this._resMap.setView([coords.lat, coords.lng], 16, { animate: false });
            }
        } catch(e) {}
    },

    renderParkingMap(prop) {
        const mapContainer = document.getElementById('parking-modal-map');
        if (!mapContainer) return;

        if (typeof window.L === 'undefined') {
            const checkTimer = setInterval(() => {
                if (typeof window.L !== 'undefined') {
                    clearInterval(checkTimer);
                    this.renderParkingMap(prop);
                }
            }, 60);
            setTimeout(() => clearInterval(checkTimer), 4000);
            return;
        }

        const propSlug = prop ? prop.slug : '';
        const propCoords = this.getPropertyCoordinates(prop);

        // Si la carte Leaflet existe déjà
        if (this._parkingMap) {
            if (this._currentParkingSlug !== propSlug || this._currentParkingLang !== I18n.currentLang) {
                this.populateParkingMarkers(prop);
            }
            this.resetParkingMapView(prop);
            return;
        }

        try {
            this._currentParkingSlug = propSlug;
            this._currentParkingLang = I18n.currentLang;

            const map = L.map('parking-modal-map', {
                center: [propCoords.lat, propCoords.lng],
                zoom: 15,
                minZoom: 11,
                maxZoom: 19,
                zoomControl: true,
                attributionControl: false,
                scrollWheelZoom: false,
                touchZoom: true
            });

            // Fond de carte OpenStreetMap
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '&copy; OpenStreetMap contributors'
            }).addTo(map);

            this._parkingMap = map;
            this._parkingMarkersGroup = L.layerGroup().addTo(map);

            // Centrage automatique au clic sur un marqueur
            map.on('popupopen', (e) => {
                if (e.popup) this.centerMapOnPopup(map, e.popup);
            });

            this.populateParkingMarkers(prop);
            this.resetParkingMapView(prop);
        } catch(err) {
            console.warn('[PropertyRenderer] Erreur carte parking Leaflet :', err);
        }
    },

    populateParkingMarkers(prop) {
        if (!this._parkingMap || !this._parkingMarkersGroup) return;
        this._parkingMarkersGroup.clearLayers();
        this._parkingMap.closePopup();
        this._currentParkingSlug = prop ? prop.slug : '';
        this._currentParkingLang = I18n.currentLang;

        const isEn = I18n.currentLang === 'en';
        const propCoords = this.getPropertyCoordinates(prop);
        const allBounds = [];

        // 1. Marqueur Logement (Doré prestige)
        const propertyIcon = L.divIcon({
            className: 'cdh-parking-marker',
            html: `
                <div style="position: relative; width: 38px; height: 38px; display: flex; align-items: center; justify-content: center;">
                    <span style="position: absolute; width: 34px; height: 34px; border-radius: 9999px; background: rgba(184, 153, 90, 0.45); animation: ping 2.4s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
                    <div style="position: relative; width: 30px; height: 30px; border-radius: 9999px; background: linear-gradient(135deg, #c5a869 0%, #b8995a 100%); border: 2.5px solid #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; color: white;">
                        <svg style="width: 15px; height: 15px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                            <polyline points="9 22 9 12 15 12 15 22"/>
                        </svg>
                    </div>
                </div>
            `,
            iconSize: [38, 38],
            iconAnchor: [19, 19]
        });

        const propMarker = L.marker([propCoords.lat, propCoords.lng], { icon: propertyIcon, zIndexOffset: 1000 });
        this._parkingPropMarker = propMarker;
        const propPopup = `
            <div class="cdh-map-popup">
                <span class="cdh-popup-badge cdh-popup-badge-gold">✦ ${isEn ? 'Your Accommodation' : 'Votre hébergement'}</span>
                <h4 class="cdh-popup-title">${Utils.escapeHtml(prop ? prop.name : '')}</h4>
                ${prop && prop.address ? `<p class="cdh-popup-addr">📍 <span>${Utils.escapeHtml(prop.address)}</span></p>` : ''}
            </div>
        `;
        propMarker.bindPopup(propPopup, { autoPan: false, closeButton: true });
        this._parkingMarkersGroup.addLayer(propMarker);
        allBounds.push([propCoords.lat, propCoords.lng]);

        // 2. Marqueurs de chaque stationnement enregistré
        const parking = prop ? prop.parking : null;
        const locations = parking && parking.locations ? (parking.locations.all || []) : [];

        locations.forEach((loc) => {
            const coords = this.getParkingCoordinates(loc, prop);
            const category = loc.category || 'free_street';
            const name = isEn ? (loc.name_en || loc.name_fr) : (loc.name_fr || loc.name_en);
            const time = isEn ? (loc.walking_time_en || loc.walking_time_fr || loc.transit_time_en || loc.transit_time_fr) : (loc.walking_time_fr || loc.walking_time_en || loc.transit_time_fr || loc.transit_time_en);
            const addr = loc.address || '';
            const mapsQuery = encodeURIComponent(
                addr ? (/\b(lyon|villeurbanne|meyzieu|bron|vaulx-en-velin|annonay|\d{5})\b/i.test(addr) ? addr : addr + ', Lyon') : `${coords.lat},${coords.lng}`
            );
            const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`;

            let bgColor = '#10b981'; // Vert Gratuit
            let badgeText = isEn ? 'Free Street' : 'Gratuit';
            let badgeClass = 'cdh-popup-badge-green';
            let iconSvg = '<span style="font-weight: 800; font-size: 13px;">P</span>';

            if (category === 'private_parking') {
                bgColor = '#8b5cf6'; // Violet Privé / Couvert
                badgeText = isEn ? 'Private Parking' : 'Privé / Couvert';
                badgeClass = 'cdh-popup-badge-purple';
                iconSvg = '<svg style="width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="4"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/></svg>';
            } else if (category === 'tcl_pr') {
                bgColor = '#ef4444'; // Rouge TCL P+R
                badgeText = isEn ? 'TCL Park & Ride' : 'Parc Relais TCL';
                badgeClass = 'cdh-popup-badge-red';
                iconSvg = '<svg style="width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><circle cx="8" cy="15" r="1"/><circle cx="16" cy="15" r="1"/></svg>';
            }

            const markerIcon = L.divIcon({
                className: 'cdh-parking-marker',
                html: `
                    <div style="position: relative; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center;">
                        <div style="width: 26px; height: 26px; border-radius: 9999px; background: ${bgColor}; border: 2px solid #ffffff; box-shadow: 0 3px 8px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; color: white;">
                            ${iconSvg}
                        </div>
                    </div>
                `,
                iconSize: [30, 30],
                iconAnchor: [15, 15]
            });

            const marker = L.marker([coords.lat, coords.lng], { icon: markerIcon });
            const directionsBtnText = isEn ? 'GPS Directions ↗' : 'Itinéraire GPS ↗';
            const notes = isEn ? (loc.notes_en || loc.notes_fr) : (loc.notes_fr || loc.notes_en);
            const pricing = isEn ? (loc.pricing_details_en || loc.pricing_details_fr) : (loc.pricing_details_fr || loc.pricing_details_en);

            const popupHtml = `
                <div class="cdh-map-popup">
                    <span class="cdh-popup-badge ${badgeClass}">${badgeText}</span>
                    <h4 class="cdh-popup-title">${Utils.escapeHtml(name)}</h4>
                    ${addr && addr.toLowerCase().trim() !== name.toLowerCase().trim() ? `<p class="cdh-popup-addr">📍 <span>${Utils.escapeHtml(addr)}</span></p>` : ''}
                    ${time ? `<div class="cdh-popup-time"><span>⏱️</span><span>${Utils.escapeHtml(time)}</span></div>` : ''}
                    ${pricing ? `<p class="cdh-popup-pricing">💶 <span>${Utils.escapeHtml(pricing)}</span></p>` : ''}
                    ${notes ? `<p class="cdh-popup-notes">ℹ️ <span>${Utils.escapeHtml(notes)}</span></p>` : ''}
                    <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" class="cdh-popup-btn">
                        <span>${directionsBtnText}</span>
                    </a>
                </div>
            `;
            marker.bindPopup(popupHtml, { autoPan: false, closeButton: true });
            this._parkingMarkersGroup.addLayer(marker);
            allBounds.push([coords.lat, coords.lng]);
        });

        // Recadrage initial selon tous les points
        this.resetParkingMapView(prop);
    },

    invalidateParkingMap() {
        this.resetParkingMapView(AppState.currentProperty);
    },

    resetParkingMapView(prop) {
        if (!this._parkingMap) return;
        try {
            this._parkingMap.closePopup();
            this._parkingMap.invalidateSize(true);

            const p = prop || AppState.currentProperty;
            if (!p) return;

            const propCoords = this.getPropertyCoordinates(p);
            const allBounds = [[propCoords.lat, propCoords.lng]];
            const locations = p.parking && p.parking.locations ? (p.parking.locations.all || []) : [];
            locations.forEach((loc) => {
                const coords = this.getParkingCoordinates(loc, p);
                allBounds.push([coords.lat, coords.lng]);
            });

            const isFullscreen = this._activeFullscreenMap === 'parking';
            const padding = isFullscreen ? [60, 60] : [30, 30];
            const maxZoom = isFullscreen ? 17 : 16;

            if (allBounds.length > 1) {
                this._parkingMap.fitBounds(allBounds, { padding, maxZoom, animate: false });
            } else {
                this._parkingMap.setView([propCoords.lat, propCoords.lng], 15, { animate: false });
            }
        } catch(e) {}
    },

    _activeFullscreenMap: null,

    toggleMapFullscreen(type) {
        const isParking = type === 'parking';
        const wrapperId = isParking ? 'parking-map-wrapper' : 'res-map-wrapper';
        const wrapper = document.getElementById(wrapperId);
        if (!wrapper) return;

        if (wrapper.classList.contains('map-wrapper-fullscreen')) {
            this.exitMapFullscreen(type);
        } else {
            this.enterMapFullscreen(type);
        }
    },

    enterMapFullscreen(type) {
        const isParking = type === 'parking';
        const wrapperId = isParking ? 'parking-map-wrapper' : 'res-map-wrapper';
        const btnId = isParking ? 'btn-fullscreen-parking' : 'btn-fullscreen-res';
        const wrapper = document.getElementById(wrapperId);
        const btn = document.getElementById(btnId);
        const map = isParking ? this._parkingMap : this._resMap;

        if (!wrapper) return;

        if (this._activeFullscreenMap && this._activeFullscreenMap !== type) {
            this.exitMapFullscreen(this._activeFullscreenMap);
        }

        // Créer un placeholder invisible pour mémoriser l'emplacement d'origine dans le DOM
        let placeholder = document.getElementById(`${wrapperId}-placeholder`);
        if (!placeholder) {
            placeholder = document.createElement('div');
            placeholder.id = `${wrapperId}-placeholder`;
            placeholder.style.display = 'none';
            wrapper.parentNode.insertBefore(placeholder, wrapper);
        }

        // Déplacer vers body pour échapper au transform et overflow du bottom-sheet
        document.body.appendChild(wrapper);

        wrapper.classList.add('map-wrapper-fullscreen');
        this._activeFullscreenMap = type;
        document.body.classList.add('map-fullscreen-active');

        // Activer le zoom molette sur grand écran quand la carte est en plein écran
        if (map && map.scrollWheelZoom) {
            try { map.scrollWheelZoom.enable(); } catch(e) {}
        }

        if (btn) {
            btn.classList.add('is-fullscreen');
            btn.setAttribute('title', I18n.t('map_fullscreen_close_title'));
            btn.setAttribute('aria-label', I18n.t('map_fullscreen_close_title'));
            const textEl = btn.querySelector('.btn-text');
            if (textEl) textEl.textContent = I18n.t('map_fullscreen_collapse');
            const iconExp = btn.querySelector('.icon-expand');
            const iconCol = btn.querySelector('.icon-collapse');
            if (iconExp) iconExp.classList.add('hidden');
            if (iconCol) iconCol.classList.remove('hidden');
        }

        if (map) {
            [20, 80, 200, 400].forEach((delay) => {
                setTimeout(() => {
                    try {
                        map.invalidateSize(true);
                        if (isParking) {
                            if (AppState.currentProperty) {
                                const allBounds = [];
                                const propCoords = this.getPropertyCoordinates(AppState.currentProperty);
                                allBounds.push([propCoords.lat, propCoords.lng]);
                                const locations = AppState.currentProperty.parking && AppState.currentProperty.parking.locations 
                                    ? (AppState.currentProperty.parking.locations.all || []) : [];
                                locations.forEach(loc => {
                                    const c = this.getParkingCoordinates(loc, AppState.currentProperty);
                                    allBounds.push([c.lat, c.lng]);
                                });
                                if (allBounds.length > 1) {
                                    map.fitBounds(allBounds, { padding: [60, 60], maxZoom: 17 });
                                } else {
                                    map.setView([propCoords.lat, propCoords.lng], 16);
                                }
                            }
                        } else {
                            if (AppState.currentProperty) {
                                const coords = this.getPropertyCoordinates(AppState.currentProperty);
                                map.setView([coords.lat, coords.lng], 16);
                            }
                        }
                    } catch(e) {}
                }, delay);
            });
        }
    },

    exitMapFullscreen(type) {
        const targetType = type || this._activeFullscreenMap;
        if (!targetType) return;

        const isParking = targetType === 'parking';
        const wrapperId = isParking ? 'parking-map-wrapper' : 'res-map-wrapper';
        const btnId = isParking ? 'btn-fullscreen-parking' : 'btn-fullscreen-res';
        const wrapper = document.getElementById(wrapperId);
        const btn = document.getElementById(btnId);
        const map = isParking ? this._parkingMap : this._resMap;

        if (wrapper) {
            wrapper.classList.remove('map-wrapper-fullscreen');
            // Replacer à l'emplacement d'origine
            const placeholder = document.getElementById(`${wrapperId}-placeholder`);
            if (placeholder && placeholder.parentNode) {
                placeholder.parentNode.insertBefore(wrapper, placeholder);
                placeholder.remove();
            }
        }

        this._activeFullscreenMap = null;
        document.body.classList.remove('map-fullscreen-active');

        // Désactiver le zoom molette hors plein écran pour préserver le défilement de la modale
        if (map && map.scrollWheelZoom) {
            try { map.scrollWheelZoom.disable(); } catch(e) {}
        }

        if (btn) {
            btn.classList.remove('is-fullscreen');
            btn.setAttribute('title', I18n.t('map_fullscreen_title'));
            btn.setAttribute('aria-label', I18n.t('map_fullscreen_title'));
            const textEl = btn.querySelector('.btn-text');
            if (textEl) textEl.textContent = I18n.t('map_fullscreen_expand');
            const iconExp = btn.querySelector('.icon-expand');
            const iconCol = btn.querySelector('.icon-collapse');
            if (iconExp) iconExp.classList.remove('hidden');
            if (iconCol) iconCol.classList.add('hidden');
        }

        if (map) {
            [20, 80, 200].forEach((delay) => {
                setTimeout(() => {
                    try {
                        map.invalidateSize(true);
                        if (isParking) {
                            this.resetParkingMapView();
                        } else {
                            this.resetReservationMapView();
                        }
                    } catch(e) {}
                }, delay);
            });
        }
    },

    updateLanguageContent() {
        if (!AppState.currentProperty) return;
        const prop = AppState.currentProperty;
        const isEn = I18n.currentLang === 'en';

        // 1. Titres de bienvenue & personnalisation VIP
        this.updateHeroAndWelcomeTitles();
        this.renderReservationCard(AppState.currentReservation);

        // 2. Carte unique Guide de bienvenue (FR ou EN selon langue active)
        const cardActive = document.getElementById('card-guide-active');
        const titleEl = document.getElementById('guide-active-title');
        const descEl = document.getElementById('guide-active-desc');

        const hasGuide = Boolean(prop.guide_fr_url || prop.guide_en_url);
        if (cardActive) {
            cardActive.classList.toggle('hidden', !hasGuide);
            cardActive.classList.add('cascade-item');
            cardActive.style.animationDelay = '0.04s';
        }
        if (titleEl) {
            titleEl.textContent = I18n.t('booklet_title');
        }
        if (descEl) {
            descEl.textContent = I18n.t('booklet_desc');
        }

        // 2a. Carte Stationnement
        const cardParking = document.getElementById('card-parking-active');
        const parkingTitleEl = document.getElementById('parking-card-title');
        const parkingDescEl = document.getElementById('parking-card-desc');
        const parkingBadgeEl = document.getElementById('parking-card-badge');
        if (parkingTitleEl) parkingTitleEl.textContent = I18n.t('parking_card_title');
        if (parkingDescEl) parkingDescEl.textContent = I18n.t('parking_card_desc');
        if (parkingBadgeEl) parkingBadgeEl.textContent = I18n.t('parking_badge');
        const parkingModalTitleEl = document.getElementById('parking-modal-title');
        const parkingModalSubEl = document.getElementById('parking-modal-subtitle');
        if (parkingModalTitleEl) parkingModalTitleEl.textContent = I18n.t('parking_modal_title');
        if (parkingModalSubEl) parkingModalSubEl.textContent = I18n.t('parking_modal_subtitle');

        if (prop.parking) {
            this.renderParkingContent(prop.parking);
        }

        // 2b. Carte Réservez votre prochain séjour
        const cardBooking = document.getElementById('card-booking-active');
        if (cardBooking) {
            cardBooking.classList.add('cascade-item');
            cardBooking.style.animationDelay = prop.wifi_ssid ? '0.12s' : '0.08s';
        }

        // 2c. Carte Avis Google
        const cardReview = document.getElementById('card-review-active');
        if (cardReview) {
            cardReview.classList.add('cascade-item');
            cardReview.style.animationDelay = prop.wifi_ssid ? '0.16s' : '0.12s';
        }

        // 2c-bis. Carte Réseaux Sociaux
        const cardSocial = document.getElementById('card-social-active');
        if (cardSocial) {
            cardSocial.classList.add('cascade-item');
            cardSocial.style.animationDelay = prop.wifi_ssid ? '0.20s' : '0.16s';
        }

        // 2d. Carte Contact Anthony (pleine largeur si nombre pair de cartes 1-col au-dessus)
        const cardContact = document.getElementById('card-contact-active');
        if (cardContact) {
            cardContact.classList.add('cascade-item');
            cardContact.style.animationDelay = prop.wifi_ssid ? '0.24s' : '0.20s';
            const singleColCardIds = [
                'card-guide-active',
                'card-parking-active',
                'prop-wifi-card',
                'card-booking-active',
                'card-review-active',
                'card-social-active'
            ];
            const visibleSingleColCount = singleColCardIds.reduce((count, id) => {
                const el = document.getElementById(id);
                return count + (el && !el.classList.contains('hidden') ? 1 : 0);
            }, 0);
            cardContact.classList.toggle('sm:col-span-2', visibleSingleColCount % 2 === 0);
        }

        // Statut d'Anthony en direct (heure française : Vert de 8h à 22h, Rouge de 22h à 8h)
        this.updateAnthonyStatus();

        // 3. Actualiser la grille des vidéos avec les titres traduits
        if (AppState.currentVideos && AppState.currentVideos.length > 0) {
            this.renderVideos(AppState.currentVideos);
        }

        // Configuration anticipée du lien direct WhatsApp
        const btnWhatsApp = document.getElementById('btn-whatsapp-anthony');
        if (btnWhatsApp) {
            const propName = (prop && prop.name) ? prop.name : (I18n.currentLang === 'en' ? 'my accommodation' : 'mon hébergement');
            const msg = I18n.currentLang === 'en'
                ? `Hello Anthony, I am currently staying at "${propName}" and I have a question regarding my stay: `
                : `Bonjour Anthony, je séjourne actuellement au logement "${propName}" et j'ai une question concernant mon séjour : `;
            btnWhatsApp.href = `https://wa.me/33675883791?text=${encodeURIComponent(msg)}`;
        }

        // Actualise la langue de l'iframe de réservation directe Superhote (?lang=en)
        ModalManager.updateBookingLanguage();

        // Actualise les libellés et infobulles des boutons plein écran des cartes 2D
        const parkingFsBtn = document.getElementById('btn-fullscreen-parking');
        if (parkingFsBtn) {
            const isFs = parkingFsBtn.classList.contains('is-fullscreen');
            const txt = parkingFsBtn.querySelector('.btn-text');
            if (txt) txt.textContent = isFs ? I18n.t('map_fullscreen_collapse') : I18n.t('map_fullscreen_expand');
            parkingFsBtn.setAttribute('title', isFs ? I18n.t('map_fullscreen_close_title') : I18n.t('map_fullscreen_title'));
            parkingFsBtn.setAttribute('aria-label', isFs ? I18n.t('map_fullscreen_close_title') : I18n.t('map_fullscreen_title'));
        }
        const resFsBtn = document.getElementById('btn-fullscreen-res');
        if (resFsBtn) {
            const isFs = resFsBtn.classList.contains('is-fullscreen');
            const txt = resFsBtn.querySelector('.btn-text');
            if (txt) txt.textContent = isFs ? I18n.t('map_fullscreen_collapse') : I18n.t('map_fullscreen_expand');
            resFsBtn.setAttribute('title', isFs ? I18n.t('map_fullscreen_close_title') : I18n.t('map_fullscreen_title'));
            resFsBtn.setAttribute('aria-label', isFs ? I18n.t('map_fullscreen_close_title') : I18n.t('map_fullscreen_title'));
        }

        // Actualise immédiatement les marqueurs et popups des cartes 2D dans la nouvelle langue
        if (this._parkingMap && AppState.currentProperty) {
            this.populateParkingMarkers(AppState.currentProperty);
        }
        if (this._resMap && AppState.currentProperty) {
            this.renderReservationMap(AppState.currentProperty);
        }

        // 4. Préchargement réactif du livret de bienvenue dans la nouvelle langue pour affichage 0ms
        let targetLang = isEn ? 'en' : 'fr';
        if (isEn && !prop.guide_en_url && prop.guide_fr_url) {
            targetLang = 'fr';
        } else if (!isEn && !prop.guide_fr_url && prop.guide_en_url) {
            targetLang = 'en';
        }
        PdfViewer.preload(prop.slug, targetLang);

        // 5. Si la modale PDF est actuellement ouverte, synchronise ses libellés, liens et URL de route
        if (AppState.isPdfModalOpen) {
            const pdfLink = document.getElementById('pdf-modal-external-link');
            if (pdfLink) {
                const pdfUrl = (targetLang === 'en')
                    ? (prop.guide_en_url || prop.guide_fr_url)
                    : (prop.guide_fr_url || prop.guide_en_url);
                if (pdfUrl) pdfLink.href = Utils.safeUrl(pdfUrl);
            }
            const pdfTitle = document.getElementById('pdf-modal-title');
            if (pdfTitle) pdfTitle.textContent = I18n.t('booklet_title');
            const pdfDesc = document.getElementById('pdf-modal-status-label');
            if (pdfDesc) pdfDesc.textContent = I18n.t('booklet_desc');
            Router.setUrl(prop.slug, 'guides', `pdf-${targetLang}`);
        }
    },

    openCurrentGuide() {
        if (!AppState.currentProperty) return;
        const prop = AppState.currentProperty;
        const isEn = I18n.currentLang === 'en';
        let targetLang = isEn ? 'en' : 'fr';
        if (isEn && !prop.guide_en_url && prop.guide_fr_url) {
            targetLang = 'fr';
        } else if (!isEn && !prop.guide_fr_url && prop.guide_en_url) {
            targetLang = 'en';
        }
        ModalManager.openPdf(targetLang);
    },

    /**
     * Détermine si Anthony est actuellement en ligne selon l'heure de Paris / France
     * - Entre 8h00 et 21h59 (heure >= 8 et < 22) => En ligne (Point Vert)
     * - Entre 22h00 et 07h59 (heure >= 22 ou < 8) => Hors ligne / Repos (Point Rouge)
     */
    isAnthonyOnlineInParis() {
        try {
            const parts = new Intl.DateTimeFormat('en-US', {
                timeZone: 'Europe/Paris',
                hour: 'numeric',
                hourCycle: 'h23'
            }).formatToParts(new Date());
            const hourPart = parts.find(p => p.type === 'hour');
            const hour = hourPart ? parseInt(hourPart.value, 10) : new Date().getHours();
            return (hour >= 8 && hour < 22);
        } catch (e) {
            const h = new Date().getHours();
            return (h >= 8 && h < 22);
        }
    },

    /**
     * Met à jour le point de statut (vert/rouge) sur la carte contact Anthony
     * ainsi que dans l'en-tête de la modale de contact.
     */
    updateAnthonyStatus() {
        const isOnline = this.isAnthonyOnlineInParis();

        const badgeEl = document.getElementById('anthony-status-badge');
        const pingEl = document.getElementById('anthony-status-ping');
        const textEl = document.getElementById('anthony-status-text');
        const badgePillEl = document.getElementById('anthony-status-badge-pill');
        const modalBadgeEl = document.getElementById('modal-anthony-status-badge');
        const modalPingEl = document.getElementById('modal-anthony-status-ping');

        if (badgeEl) {
            if (isOnline) {
                badgeEl.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-[1.5px] border-white dark:border-[#28344c] flex items-center justify-center shadow-xs transition-colors duration-300';
                badgeEl.title = (I18n.currentLang === 'en' ? 'Online for your stay (8am - 10pm Paris time)' : 'En ligne pour votre séjour (8h - 22h heure de Paris)');
            } else {
                badgeEl.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-red-500 border-[1.5px] border-white dark:border-[#28344c] flex items-center justify-center shadow-xs transition-colors duration-300';
                badgeEl.title = (I18n.currentLang === 'en' ? 'Currently offline (hours: 8am - 10pm Paris time)' : 'Actuellement en repos (horaires : 8h - 22h heure française)');
            }
        }

        if (pingEl) {
            if (isOnline) {
                pingEl.classList.remove('hidden');
            } else {
                pingEl.classList.add('hidden');
            }
        }

        if (badgePillEl) {
            if (isOnline) {
                badgePillEl.className = 'inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex-shrink-0 whitespace-nowrap';
            } else {
                badgePillEl.className = 'inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex-shrink-0 whitespace-nowrap';
            }
        }

        if (textEl) {
            const key = isOnline ? 'anthony_status_online' : 'anthony_status_offline';
            textEl.setAttribute('data-i18n', key);
            textEl.textContent = I18n.t(key);
        }

        if (modalBadgeEl) {
            if (isOnline) {
                modalBadgeEl.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-[1.5px] border-white dark:border-[#28344c] flex items-center justify-center shadow-xs transition-colors duration-300';
                modalBadgeEl.title = (I18n.currentLang === 'en' ? 'Online for your stay (8am - 10pm Paris time)' : 'En ligne pour votre séjour (8h - 22h heure de Paris)');
            } else {
                modalBadgeEl.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-red-500 border-[1.5px] border-white dark:border-[#28344c] flex items-center justify-center shadow-xs transition-colors duration-300';
                modalBadgeEl.title = (I18n.currentLang === 'en' ? 'Currently offline (hours: 8am - 10pm Paris time)' : 'Actuellement en repos (horaires : 8h - 22h heure française)');
            }
        }

        if (modalPingEl) {
            if (isOnline) {
                modalPingEl.classList.remove('hidden');
            } else {
                modalPingEl.classList.add('hidden');
            }
        }
    },

    toggleParkingSection(id) {
        const content = document.getElementById(`parking-acc-content-${id}`);
        const trigger = document.getElementById(`parking-acc-trigger-${id}`);
        if (!content || !trigger) return;

        const isHidden = content.classList.contains('hidden');

        // Ferme automatiquement tous les accordéons (un seul ouvert à la fois)
        const allContents = document.querySelectorAll('[id^="parking-acc-content-"]');
        const allTriggers = document.querySelectorAll('[id^="parking-acc-trigger-"]');
        allContents.forEach(el => el.classList.add('hidden'));
        allTriggers.forEach(btn => {
            btn.setAttribute('aria-expanded', 'false');
            const ch = btn.querySelector('.acc-chevron');
            if (ch) ch.classList.remove('rotate-180');
        });

        // Si la section cliquée était fermée, on l'ouvre
        if (isHidden) {
            content.classList.remove('hidden');
            trigger.setAttribute('aria-expanded', 'true');
            const chevron = trigger.querySelector('.acc-chevron');
            if (chevron) {
                chevron.classList.add('rotate-180');
            }
        }
    },

    renderParkingContent(parking) {
        const container = document.getElementById('parking-modal-body');
        if (!container || !parking) return;
        const isEn = I18n.currentLang === 'en';
        const gen = parking.general || {};
        const locs = parking.locations || {};

        // Prise en charge des tables V2 spécialisées avec fallback rétrocompatible
        let freeStreets = locs.free_street || [];
        let freeSpots = locs.free_spot || [];
        if ((!freeStreets.length && !freeSpots.length) && Array.isArray(locs.free_spots)) {
            freeSpots = locs.free_spots.filter(s => s.spot_type === 'spot');
            freeStreets = locs.free_spots.filter(s => s.spot_type !== 'spot');
        }

        const privateParkings = locs.private_parking || locs.private_lots || [];
        const tclPrs = locs.tcl_pr || locs.tcl_prs || [];

        let html = '';

        // 1. Règle d'or / Avertissement primordial
        const ruleText = isEn ? (gen.important_rule_en || gen.important_rule_fr) : (gen.important_rule_fr || gen.important_rule_en);
        if (ruleText) {
            html += `
                <div class="p-3.5 sm:p-4 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-3">
                    <span class="text-base flex-shrink-0">⚠️</span>
                    <div class="flex-1 min-w-0">
                        <span class="font-bold uppercase tracking-wider text-[10px] block text-amber-800 dark:text-amber-300 mb-0.5">${I18n.t('parking_rule_label')}</span>
                        <p class="leading-relaxed font-medium">${Utils.escapeHtml(ruleText)}</p>
                    </div>
                </div>
            `;
        }

        // Introduction concise
        const introText = isEn ? (gen.intro_en || gen.intro_fr) : (gen.intro_fr || gen.intro_en);
        if (introText) {
            html += `
                <p class="text-xs text-ink-soft dark:text-gray-300 px-1 leading-relaxed">
                    ${Utils.escapeHtml(introText)}
                </p>
            `;
        }

        // 2. ACCORDÉON - SECTION 1 : Stationnement gratuit (free_street & free_spot)
        const totalFree = freeStreets.length + freeSpots.length;
        if (totalFree > 0) {
            let freeCards = '';

            // Arrêt minute gratuit (ex: Super U)
            freeSpots.forEach(spot => {
                const name = isEn ? (spot.name_en || spot.name_fr) : spot.name_fr;
                const walk = isEn ? (spot.walking_time_en || spot.walking_time_fr) : spot.walking_time_fr;
                const notes = isEn ? (spot.notes_en || spot.notes_fr) : spot.notes_fr;
                const spotQueryAddress = (spot.address || spot.name_fr || '');
                const hasCityOrZip = /\b(Lyon|Villeurbanne|Bron|Caluire|Vénissieux|Oullins|69\d{3})\b/i.test(spotQueryAddress);
                const mapsQuery = encodeURIComponent(spotQueryAddress + (hasCityOrZip ? '' : ' Lyon'));
                freeCards += `
                    <div class="p-3 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="font-bold text-xs sm:text-sm text-emerald-800 dark:text-emerald-300">${Utils.escapeHtml(name)}</span>
                            <div class="flex items-center gap-1.5 flex-shrink-0">
                                <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-600 text-white">${I18n.t('parking_free_tag')}</span>
                                <a href="https://www.google.com/maps/search/?api=1&query=${mapsQuery}" target="_blank" rel="noopener noreferrer"
                                   class="w-6 h-6 rounded-md bg-emerald-600/20 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-300 flex items-center justify-center transition text-xs"
                                   title="${I18n.t('parking_maps_btn')}">
                                    📍
                                </a>
                            </div>
                        </div>
                        <p class="text-[11px] text-ink-soft dark:text-gray-300">📍 ${Utils.escapeHtml(spot.address || '')}</p>
                        ${walk ? `<p class="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">🚶 ${Utils.escapeHtml(walk)}</p>` : ''}
                        ${notes ? `<p class="text-[11px] text-ink-faint dark:text-gray-400 italic">${Utils.escapeHtml(notes)}</p>` : ''}
                    </div>
                `;
            });

            // Rues gratuites
            if (freeStreets.length > 0) {
                freeCards += `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">`;
                freeStreets.forEach(street => {
                    const name = isEn ? (street.name_en || street.name_fr) : street.name_fr;
                    const walk = isEn ? (street.walking_time_en || street.walking_time_fr) : street.walking_time_fr;
                    const notes = isEn ? (street.notes_en || street.notes_fr) : street.notes_fr;
                    const queryAddress = (street.address || street.name_fr || '');
                    const hasCityOrZip = /\b(Lyon|Villeurbanne|Bron|Caluire|Vénissieux|Oullins|69\d{3})\b/i.test(queryAddress);
                    const mapsQuery = encodeURIComponent(queryAddress + (hasCityOrZip ? '' : ' Lyon'));
                    freeCards += `
                        <div class="p-2.5 rounded-xl bg-[#faf9f6] dark:bg-[#1e2739] border border-[#e2e4e6] dark:border-[#38455d] flex items-center justify-between gap-2">
                            <div class="min-w-0 pr-1">
                                <h5 class="text-xs font-bold text-ink dark:text-white truncate">${Utils.escapeHtml(name)}</h5>
                                ${walk ? `<p class="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold truncate mt-0.5">🚶 ${Utils.escapeHtml(walk)}</p>` : ''}
                                ${notes ? `<p class="text-[10px] text-ink-faint dark:text-gray-400 leading-tight mt-0.5">${Utils.escapeHtml(notes)}</p>` : ''}
                            </div>
                            <a href="https://www.google.com/maps/search/?api=1&query=${mapsQuery}" target="_blank" rel="noopener noreferrer"
                               class="w-7 h-7 rounded-lg bg-gold/10 hover:bg-gold hover:text-white text-gold flex items-center justify-center flex-shrink-0 transition text-xs"
                               title="${I18n.t('parking_maps_btn')}">
                                📍
                            </a>
                        </div>
                    `;
                });
                freeCards += `</div>`;
            }

            const freeNotes = isEn ? (gen.free_parking_notes_en || gen.free_parking_notes_fr) : gen.free_parking_notes_fr;
            if (freeNotes) {
                freeCards += `<p class="text-[10px] text-ink-faint dark:text-gray-400 italic px-1 pt-1">${Utils.escapeHtml(freeNotes)}</p>`;
            }

            html += `
                <div class="rounded-2xl border border-[#e2e4e6] dark:border-[#38455d] overflow-hidden bg-white dark:bg-[#243047] shadow-2xs">
                    <button type="button" id="parking-acc-trigger-free" onclick="toggleParkingSection('free')" aria-expanded="false"
                            class="w-full flex items-center justify-between p-3.5 bg-[#faf9f6] dark:bg-[#1e2739] hover:bg-gold/5 transition text-left cursor-pointer group">
                        <div class="flex items-center space-x-3 min-w-0 pr-2">
                            <div class="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0 text-sm">
                                🟢
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2">
                                    <h4 class="text-xs sm:text-sm font-bold text-ink dark:text-white group-hover:text-gold transition truncate">${I18n.t('parking_sec_free_title')}</h4>
                                    <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex-shrink-0">${totalFree} ${isEn ? 'spots' : 'options'}</span>
                                </div>
                                <p class="text-[11px] text-ink-soft dark:text-gray-400 truncate mt-0.5">${I18n.t('parking_sec_free_desc')}</p>
                            </div>
                        </div>
                        <svg class="w-4 h-4 text-ink-faint dark:text-gray-400 transform transition-transform duration-200 acc-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
                    </button>
                    <div id="parking-acc-content-free" class="p-3.5 space-y-2.5 border-t border-[#e2e4e6] dark:border-[#38455d] hidden">
                        ${freeCards}
                    </div>
                </div>
            `;
        }

        // 3. ACCORDÉON - SECTION 2 : Stationnement payant dans la rue (EasyPark)
        const streetSched = isEn ? (gen.street_parking_schedule_en || gen.street_parking_schedule_fr) : (gen.street_parking_schedule_fr || gen.street_parking_schedule_en);
        const streetRates = isEn ? (gen.street_parking_rates_en || gen.street_parking_rates_fr) : (gen.street_parking_rates_fr || gen.street_parking_rates_en);
        const streetInfo = isEn ? (gen.street_parking_info_en || gen.street_parking_info_fr) : (gen.street_parking_info_fr || gen.street_parking_info_en);
        const streetApp = gen.street_parking_app || 'EasyPark';

        if (streetSched || streetRates || streetInfo) {
            html += `
                <div class="rounded-2xl border border-[#e2e4e6] dark:border-[#38455d] overflow-hidden bg-white dark:bg-[#243047] shadow-2xs">
                    <button type="button" id="parking-acc-trigger-street" onclick="toggleParkingSection('street')" aria-expanded="false"
                            class="w-full flex items-center justify-between p-3.5 bg-[#faf9f6] dark:bg-[#1e2739] hover:bg-gold/5 transition text-left cursor-pointer group">
                        <div class="flex items-center space-x-3 min-w-0 pr-2">
                            <div class="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0 text-sm">
                                🅿️
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2">
                                    <h4 class="text-xs sm:text-sm font-bold text-ink dark:text-white group-hover:text-gold transition truncate">${I18n.t('parking_sec_street_title')}</h4>
                                    <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex-shrink-0">${Utils.escapeHtml(streetApp)}</span>
                                </div>
                                <p class="text-[11px] text-ink-soft dark:text-gray-400 truncate mt-0.5">${I18n.t('parking_sec_street_desc')}</p>
                            </div>
                        </div>
                        <svg class="w-4 h-4 text-ink-faint dark:text-gray-400 transform transition-transform duration-200 acc-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
                    </button>
                    <div id="parking-acc-content-street" class="p-3.5 space-y-3 border-t border-[#e2e4e6] dark:border-[#38455d] hidden">
                        ${streetInfo ? `<p class="text-xs text-ink-soft dark:text-gray-300 leading-relaxed">${Utils.escapeHtml(streetInfo)}</p>` : ''}
                        
                        ${streetSched ? `
                            <div class="p-3 rounded-xl bg-[#faf9f6] dark:bg-[#1e2739] border border-[#e2e4e6] dark:border-[#38455d]">
                                <span class="text-[10px] font-bold text-gold uppercase tracking-wider block mb-1">🕒 ${I18n.t('parking_street_schedule_title')}</span>
                                <p class="text-xs font-medium text-ink dark:text-white leading-relaxed">${Utils.escapeHtml(streetSched)}</p>
                            </div>
                        ` : ''}

                        ${streetRates ? `
                            <div class="p-3 rounded-xl bg-[#faf9f6] dark:bg-[#1e2739] border border-[#e2e4e6] dark:border-[#38455d]">
                                <span class="text-[10px] font-bold text-gold uppercase tracking-wider block mb-1">💶 ${I18n.t('parking_street_rates_title')}</span>
                                <div class="text-xs text-ink dark:text-white space-y-1 font-mono">${Utils.escapeHtml(streetRates).replace(/\n/g, '<br>')}</div>
                            </div>
                        ` : ''}

                        <a href="https://www.easypark.com" target="_blank" rel="noopener noreferrer"
                           class="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold transition shadow-xs">
                            <span>🅿️</span> ${I18n.t('parking_easypark_btn')} (${Utils.escapeHtml(streetApp)}) ↗
                        </a>
                    </div>
                </div>
            `;
        }

        // 4. ACCORDÉON - SECTION 3 : Parkings privés & couverts
        if (privateParkings.length > 0) {
            let privCards = '';
            privateParkings.forEach(p => {
                const name = isEn ? (p.name_en || p.name_fr) : p.name_fr;
                const walk = isEn ? (p.walking_time_en || p.walking_time_fr) : p.walking_time_fr;
                const rates = isEn ? (p.rates_en || p.rates_fr) : p.rates_fr;
                const hours = isEn ? (p.opening_hours_en || p.opening_hours_fr) : p.opening_hours_fr;
                const vehicles = isEn ? (p.suitable_vehicles_en || p.suitable_vehicles_fr) : p.suitable_vehicles_fr;
                const notes = isEn ? (p.notes_en || p.notes_fr) : p.notes_fr;
                const mapsQuery = encodeURIComponent(p.address || name);

                privCards += `
                    <div class="p-3 sm:p-3.5 rounded-xl bg-[#faf9f6] dark:bg-[#1e2739] border border-[#e2e4e6] dark:border-[#38455d] space-y-2">
                        <div class="flex items-start justify-between gap-2">
                            <div>
                                <h5 class="text-xs sm:text-sm font-bold text-ink dark:text-white">${Utils.escapeHtml(name)}</h5>
                                <p class="text-[11px] text-ink-faint dark:text-gray-400 mt-0.5">📍 ${Utils.escapeHtml(p.address || '')}</p>
                            </div>
                            ${p.operator ? `<span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gold/15 text-gold-text dark:text-gold border border-gold/30 flex-shrink-0 whitespace-nowrap">${Utils.escapeHtml(p.operator)}</span>` : ''}
                        </div>

                        <div class="flex flex-wrap gap-1.5 text-[10px]">
                            ${walk ? `<span class="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-ink dark:text-gray-300 font-medium">🚶 ${Utils.escapeHtml(walk)}</span>` : ''}
                            ${p.max_height ? `<span class="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold">↕️ Max ${Utils.escapeHtml(p.max_height)}</span>` : ''}
                            ${hours ? `<span class="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-ink dark:text-gray-300">🕒 ${Utils.escapeHtml(hours)}</span>` : ''}
                        </div>

                        ${rates ? `<p class="text-xs font-semibold text-gold-text dark:text-gold bg-gold/10 dark:bg-gold/15 p-2 rounded-lg">💶 ${Utils.escapeHtml(rates)}</p>` : ''}
                        ${vehicles ? `<p class="text-[11px] text-ink-soft dark:text-gray-300">🚗 ${Utils.escapeHtml(vehicles)}</p>` : ''}
                        ${notes ? `<p class="text-[10px] text-ink-faint dark:text-gray-400 italic">${Utils.escapeHtml(notes)}</p>` : ''}

                        <div class="flex items-center gap-2 pt-1">
                            <a href="https://www.google.com/maps/search/?api=1&query=${mapsQuery}" target="_blank" rel="noopener noreferrer"
                               class="flex-1 py-1.5 px-3 rounded-lg bg-gray-200 dark:bg-gray-700 hover:bg-gold hover:text-white dark:hover:bg-gold text-ink dark:text-white text-xs font-semibold text-center transition">
                                📍 ${I18n.t('parking_maps_btn')}
                            </a>
                            ${p.booking_url ? `
                                <a href="${Utils.escapeHtml(Utils.safeUrl(p.booking_url))}" target="_blank" rel="noopener noreferrer"
                                   class="flex-1 py-1.5 px-3 rounded-lg bg-gold hover:bg-[#a38234] text-white text-xs font-bold text-center transition shadow-xs">
                                    🎫 ${I18n.t('parking_book_btn')} ↗
                                </a>
                            ` : ''}
                        </div>
                    </div>
                `;
            });

            html += `
                <div class="rounded-2xl border border-[#e2e4e6] dark:border-[#38455d] overflow-hidden bg-white dark:bg-[#243047] shadow-2xs">
                    <button type="button" id="parking-acc-trigger-private" onclick="toggleParkingSection('private')" aria-expanded="false"
                            class="w-full flex items-center justify-between p-3.5 bg-[#faf9f6] dark:bg-[#1e2739] hover:bg-gold/5 transition text-left cursor-pointer group">
                        <div class="flex items-center space-x-3 min-w-0 pr-2">
                            <div class="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center flex-shrink-0 text-sm">
                                🏢
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2">
                                    <h4 class="text-xs sm:text-sm font-bold text-ink dark:text-white group-hover:text-gold transition truncate">${I18n.t('parking_sec_private_title')}</h4>
                                    <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex-shrink-0">${privateParkings.length} ${isEn ? 'lots' : 'parkings'}</span>
                                </div>
                                <p class="text-[11px] text-ink-soft dark:text-gray-400 truncate mt-0.5">${I18n.t('parking_sec_private_desc')}</p>
                            </div>
                        </div>
                        <svg class="w-4 h-4 text-ink-faint dark:text-gray-400 transform transition-transform duration-200 acc-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
                    </button>
                    <div id="parking-acc-content-private" class="p-3.5 space-y-2.5 border-t border-[#e2e4e6] dark:border-[#38455d] hidden">
                        ${privCards}
                    </div>
                </div>
            `;
        }

        // 5. ACCORDÉON - SECTION 4 : Parkings Relais TCL (P+R)
        if (tclPrs.length > 0) {
            let tclCards = '';
            const tclCond = isEn ? (gen.tcl_conditions_en || gen.tcl_conditions_fr) : (gen.tcl_conditions_fr || gen.tcl_conditions_en);

            if (tclCond) {
                tclCards += `
                    <div class="p-3 rounded-xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs leading-relaxed font-medium">
                        <span class="font-bold text-[10px] uppercase tracking-wider block text-amber-800 dark:text-amber-300 mb-0.5">🚇 ${I18n.t('parking_tcl_rule_title')}</span>
                        ${Utils.escapeHtml(tclCond)}
                    </div>
                `;
            }

            tclPrs.forEach(pr => {
                const name = isEn ? (pr.name_en || pr.name_fr) : pr.name_fr;
                const hours = isEn ? (pr.opening_hours_en || pr.opening_hours_fr) : pr.opening_hours_fr;
                const transit = isEn ? (pr.transit_time_en || pr.transit_time_fr) : pr.transit_time_fr;
                const walk = isEn ? (pr.walking_time_en || pr.walking_time_fr) : pr.walking_time_fr;
                const reach = isEn ? (pr.how_to_reach_en || pr.how_to_reach_fr) : pr.how_to_reach_fr;
                const notes = isEn ? (pr.notes_en || pr.notes_fr) : pr.notes_fr;
                const mapsQuery = encodeURIComponent(pr.address || name);

                tclCards += `
                    <div class="p-3 sm:p-3.5 rounded-xl bg-[#faf9f6] dark:bg-[#1e2739] border border-[#e2e4e6] dark:border-[#38455d] space-y-2">
                        <div class="flex items-start justify-between gap-2">
                            <div>
                                <h5 class="text-xs sm:text-sm font-bold text-ink dark:text-white">${Utils.escapeHtml(name)}</h5>
                                <p class="text-[11px] text-ink-faint dark:text-gray-400 mt-0.5">📍 ${Utils.escapeHtml(pr.address || '')}</p>
                            </div>
                            ${pr.capacity ? `<span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex-shrink-0">${Utils.escapeHtml(pr.capacity)}</span>` : ''}
                        </div>

                        <div class="flex flex-wrap gap-1.5 text-[10px]">
                            ${transit ? `<span class="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold">⏱️ ${Utils.escapeHtml(transit)}</span>` : ''}
                            ${walk ? `<span class="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-ink dark:text-gray-300 font-medium">🚶 ${Utils.escapeHtml(walk)}</span>` : ''}
                            ${hours ? `<span class="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-ink dark:text-gray-300">🕒 ${Utils.escapeHtml(hours)}</span>` : ''}
                        </div>

                        ${reach ? `
                            <div class="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/40 text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                                <span class="font-bold block text-[10px] uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-0.5">${I18n.t('parking_how_to_reach')} :</span>
                                ${Utils.escapeHtml(reach)}
                            </div>
                        ` : ''}

                        ${notes ? `<p class="text-[10px] text-ink-faint dark:text-gray-400 italic">${Utils.escapeHtml(notes)}</p>` : ''}

                        <div class="flex items-center gap-2 pt-1">
                            <a href="https://www.google.com/maps/search/?api=1&query=${mapsQuery}" target="_blank" rel="noopener noreferrer"
                               class="flex-1 py-1.5 px-3 rounded-lg bg-gray-200 dark:bg-gray-700 hover:bg-gold hover:text-white text-ink dark:text-white text-xs font-semibold text-center transition">
                                📍 ${I18n.t('parking_maps_btn')}
                            </a>
                            <a href="${Utils.escapeHtml(Utils.safeUrl(pr.booking_url || 'https://www.tcl.fr/se-deplacer/voitures-et-reseau-tcl/parcs-relais-pr-voitures'))}" target="_blank" rel="noopener noreferrer"
                               class="flex-1 py-1.5 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold text-center transition shadow-xs">
                                🚇 ${I18n.t('parking_tcl_btn')} ↗
                            </a>
                        </div>
                    </div>
                `;
            });

            html += `
                <div class="rounded-2xl border border-[#e2e4e6] dark:border-[#38455d] overflow-hidden bg-white dark:bg-[#243047] shadow-2xs">
                    <button type="button" id="parking-acc-trigger-tcl" onclick="toggleParkingSection('tcl')" aria-expanded="false"
                            class="w-full flex items-center justify-between p-3.5 bg-[#faf9f6] dark:bg-[#1e2739] hover:bg-gold/5 transition text-left cursor-pointer group">
                        <div class="flex items-center space-x-3 min-w-0 pr-2">
                            <div class="w-8 h-8 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center flex-shrink-0 text-sm">
                                🚇
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2">
                                    <h4 class="text-xs sm:text-sm font-bold text-ink dark:text-white group-hover:text-gold transition truncate">${I18n.t('parking_sec_tcl_title')}</h4>
                                    <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 flex-shrink-0">${tclPrs.length} ${isEn ? 'P+R' : 'parcs'}</span>
                                </div>
                                <p class="text-[11px] text-ink-soft dark:text-gray-400 truncate mt-0.5">${I18n.t('parking_sec_tcl_desc')}</p>
                            </div>
                        </div>
                        <svg class="w-4 h-4 text-ink-faint dark:text-gray-400 transform transition-transform duration-200 acc-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
                    </button>
                    <div id="parking-acc-content-tcl" class="p-3.5 space-y-2.5 border-t border-[#e2e4e6] dark:border-[#38455d] hidden">
                        ${tclCards}
                    </div>
                </div>
            `;
        }

        if (!html.trim()) {
            html = `
                <div class="p-8 text-center rounded-2xl bg-[#faf9f6] dark:bg-[#1e2739] border border-[#e2e4e6] dark:border-[#38455d] space-y-2">
                    <span class="text-3xl block">🅿️</span>
                    <h5 class="text-xs sm:text-sm font-bold text-ink dark:text-white">${isEn ? 'No parking information' : 'Aucune information de stationnement'}</h5>
                    <p class="text-[11px] text-ink-faint dark:text-gray-400 max-w-xs mx-auto">${isEn ? 'No specific parking options are registered for this property yet.' : 'Aucun emplacement de stationnement n\'est configuré pour cet hébergement.'}</p>
                </div>
            `;
        }

        const accordionsContainer = document.getElementById('parking-accordions-container');
        if (accordionsContainer) {
            accordionsContainer.innerHTML = html;
        } else if (container) {
            container.innerHTML = html;
        }

        this.renderParkingMap(AppState.currentProperty);
    },

    renderVideos(videos) {
        const container = document.getElementById('videos-list');
        if (!container) return;
        container.innerHTML = '';
        const isEn = I18n.currentLang === 'en';

        const searchWrapper = document.getElementById('video-search-wrapper') || document.querySelector('#content-videos [role="search"]');
        const noVideoFoundEl = document.getElementById('no-video-found');
        if (noVideoFoundEl) noVideoFoundEl.classList.add('hidden');

        if (!videos || videos.length === 0) {
            if (searchWrapper) searchWrapper.classList.add('hidden');

            const emptyCard = document.createElement('div');
            emptyCard.className = 'col-span-full py-10 px-6 text-center rounded-2xl border border-dashed border-[#e2e4e6] dark:border-[#38455d] bg-[#faf9f6]/60 dark:bg-[#1e2739]/40 max-w-md mx-auto my-2';
            emptyCard.innerHTML = `
                <div class="w-14 h-14 mx-auto mb-3.5 rounded-2xl bg-gold/10 dark:bg-gold/15 flex items-center justify-center text-gold shadow-2xs">
                    <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                    </svg>
                </div>
                <h3 class="font-bold text-sm sm:text-base text-ink dark:text-white mb-1.5">
                    ${I18n.t('no_videos_title')}
                </h3>
                <p class="text-xs sm:text-sm text-ink-soft dark:text-gray-300 max-w-xs mx-auto leading-relaxed mb-4">
                    ${I18n.t('no_videos_desc')}
                </p>
                <button onclick="navigateToTab('guides')" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gold text-white text-xs font-semibold shadow-xs hover:bg-gold-dark transition active:scale-95">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
                    <span>${I18n.t('no_videos_back_btn')}</span>
                </button>
            `;
            container.appendChild(emptyCard);
            return;
        }

        if (searchWrapper) searchWrapper.classList.remove('hidden');

        videos.forEach((video, index) => {
            const card = document.createElement('div');
            card.className = 'video-card card-interactive cascade-item cursor-pointer flex items-center p-3.5 rounded-2xl shadow-xs group';
            card.style.animationDelay = `${Math.min(index * 40, 400)}ms`;
            const cleanTitle = (video.title_fr + ' ' + (video.title_en || ''))
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            card.setAttribute('data-title', cleanTitle);
            card.onclick = () => ModalManager.openVideo(video);

            const bgClass = Utils.sanitizeClassName(video.icon_bg_color, 'bg-blue-50');
            const textClass = Utils.sanitizeClassName(video.icon_text_color, 'text-blue-500');

            const primaryTitle = isEn ? (video.title_en || video.title_fr) : video.title_fr;
            const secondaryTitle = isEn ? (video.title_en ? video.title_fr : '') : (video.title_en || '');

            card.innerHTML = `
                <div class="w-11 h-11 flex-shrink-0 ${bgClass} ${textClass} rounded-xl flex items-center justify-center text-xl mr-3.5">
                    ${Utils.escapeHtml(video.icon || '💡')}
                </div>
                <div class="flex-1 min-w-0 pr-2">
                    <h3 class="font-semibold text-sm text-ink dark:text-white truncate group-hover:text-gold transition">
                        ${Utils.escapeHtml(primaryTitle)}
                    </h3>
                    ${secondaryTitle ? `<p class="text-[11px] text-ink-faint dark:text-gray-400 truncate">${Utils.escapeHtml(secondaryTitle)}</p>` : ''}
                </div>
                <div class="w-8 h-8 rounded-full bg-[#f3f3ec] dark:bg-[#1e2739] flex items-center justify-center text-gold group-hover:bg-gold group-hover:text-white transition flex-shrink-0">
                    <svg class="w-4 h-4 ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                </div>
            `;
            container.appendChild(card);
        });

        const searchInput = document.getElementById('video-search');
        if (searchInput && searchInput.value.trim().length > 0) {
            VideoSearch.filter();
        }
    },

    _tabAnimTimeout: null,
    _motionTimer: null,

    triggerTabMotion(tabId) {
        const btnGuides = document.getElementById('btn-tab-guides');
        const btnVideos = document.getElementById('btn-tab-videos');
        if (!btnGuides || !btnVideos) return;

        // 1. Annuler tout timer précédent
        if (this._motionTimer) {
            clearTimeout(this._motionTimer);
            this._motionTimer = null;
        }

        // 2. Nettoyer immédiatement la classe d'animation sur TOUTES les icônes d'onglets
        const allIcons = document.querySelectorAll('.segmented-nav .tab-svg-icon');
        allIcons.forEach(icon => {
            icon.classList.remove('is-animating');
        });

        // 3. Identifier le bouton HTML et l'icône SVG à animer
        const targetBtn = tabId === 'guides' ? btnGuides : btnVideos;
        const targetIcon = targetBtn ? targetBtn.querySelector('.tab-svg-icon') : null;
        if (!targetBtn || !targetIcon) return;

        // 4. Forcer un vrai reflow du moteur de rendu sur les éléments HTML parents (HTMLElement.offsetWidth)
        // Indispensable car SVGElement.offsetWidth est undefined en spécification SVG standard
        void targetBtn.offsetWidth;
        const iconWrapper = targetBtn.querySelector('.tab-icon-wrapper');
        if (iconWrapper) void iconWrapper.offsetWidth;

        // 5. Réenclencher l'animation au frame suivant pour garantir le redémarrage à 0ms
        requestAnimationFrame(() => {
            targetIcon.classList.add('is-animating');

            // 6. Nettoyer automatiquement après la fin de l'animation (480ms) pour préparer le prochain clic
            this._motionTimer = setTimeout(() => {
                targetIcon.classList.remove('is-animating');
                this._motionTimer = null;
            }, 480);
        });
    },

    switchTab(tabId, animate = false) {
        const prevTab = AppState.currentActiveTab;
        if (prevTab === tabId && !animate) return;

        AppState.currentActiveTab = tabId;

        const btnGuides = document.getElementById('btn-tab-guides');
        const btnVideos = document.getElementById('btn-tab-videos');
        const contentGuides = document.getElementById('content-guides');
        const contentVideos = document.getElementById('content-videos');
        const wrapper = document.getElementById('tab-panels-wrapper');

        if (!contentGuides || !contentVideos) return;

        const isGuides = tabId === 'guides';

        if (btnGuides) {
            btnGuides.classList.toggle('active', isGuides);
            btnGuides.setAttribute('aria-selected', isGuides ? 'true' : 'false');
        }
        if (btnVideos) {
            btnVideos.classList.toggle('active', !isGuides);
            btnVideos.setAttribute('aria-selected', !isGuides ? 'true' : 'false');
        }

        // Déclenchement du motion design exclusif sur l'icône SVG de l'onglet sélectionné
        this.triggerTabMotion(tabId);

        // Si pas d'animation demandée ou premier chargement
        if (!animate || !prevTab || prevTab === tabId) {
            contentGuides.classList.toggle('hidden', !isGuides);
            contentVideos.classList.toggle('hidden', isGuides);
            contentGuides.classList.remove('tab-slide-in-right', 'tab-slide-in-left', 'tab-slide-out-left', 'tab-slide-out-right');
            contentVideos.classList.remove('tab-slide-in-right', 'tab-slide-in-left', 'tab-slide-out-left', 'tab-slide-out-right');
            if (wrapper) {
                wrapper.style.height = '';
                wrapper.style.transition = '';
            }
            ScrollManager.updatePageScrollState();
        } else {
            // Direction du glissement :
            // Guides -> Vidéos : glissement vers la gauche (forward)
            // Vidéos -> Guides : glissement vers la droite (backward)
            const isForward = !isGuides;

            const outgoing = isGuides ? contentVideos : contentGuides;
            const incoming = isGuides ? contentGuides : contentVideos;

            if (this._tabAnimTimeout) {
                clearTimeout(this._tabAnimTimeout);
                this._tabAnimTimeout = null;
                if (wrapper) {
                    wrapper.style.height = '';
                    wrapper.style.transition = '';
                }
            }

            contentGuides.classList.remove('tab-slide-in-right', 'tab-slide-in-left', 'tab-slide-out-left', 'tab-slide-out-right');
            contentVideos.classList.remove('tab-slide-in-right', 'tab-slide-in-left', 'tab-slide-out-left', 'tab-slide-out-right');

            // Stabilisation absolue de la hauteur pour empêcher tout sursaut vertical
            if (wrapper) {
                const currentH = outgoing.offsetHeight || 0;
                incoming.classList.remove('hidden');
                const targetH = incoming.offsetHeight || currentH;
                if (currentH > 0 && targetH > 0) {
                    wrapper.style.height = `${currentH}px`;
                    wrapper.style.transition = 'height 0.32s cubic-bezier(0.25, 1, 0.5, 1)';
                    requestAnimationFrame(() => {
                        wrapper.style.height = `${targetH}px`;
                    });
                }
            } else {
                incoming.classList.remove('hidden');
            }

            void outgoing.offsetHeight; // Force reflow

            if (isForward) {
                outgoing.classList.add('tab-slide-out-left');
                incoming.classList.add('tab-slide-in-right');
            } else {
                outgoing.classList.add('tab-slide-out-right');
                incoming.classList.add('tab-slide-in-left');
            }

            this._tabAnimTimeout = setTimeout(() => {
                outgoing.classList.add('hidden');
                outgoing.classList.remove('tab-slide-out-left', 'tab-slide-out-right');
                incoming.classList.remove('tab-slide-in-right', 'tab-slide-in-left');
                if (wrapper) {
                    wrapper.style.height = '';
                    wrapper.style.transition = '';
                }
                this._tabAnimTimeout = null;
                ScrollManager.updatePageScrollState();
            }, 320);
        }
    },

    navigateTab(tabId) {
        const isSwitching = AppState.currentActiveTab && AppState.currentActiveTab !== tabId;
        this.switchTab(tabId, isSwitching);
        if (!isSwitching) {
            // Rejouer l'animation de micro-interaction même au clic sur l'onglet déjà actif
            this.triggerTabMotion(tabId);
        }
        Router.setUrl(AppState.currentSlug, tabId);
    }
};

export const ListRenderer = {
    render(props) {
        const container = document.getElementById('properties-container');
        container.innerHTML = '';

        // Réinitialisation du manifeste PWA sur le portail d'accueil
        const manifestLink = document.getElementById('app-manifest-link');
        if (manifestLink) {
            manifestLink.href = `${BASE_PATH}manifest.php`;
        }
        const appleTitleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
        if (appleTitleMeta) {
            appleTitleMeta.setAttribute('content', "Carré d'Hôtes");
        }
        const canonicalLink = document.getElementById('app-canonical-link');
        if (canonicalLink) {
            canonicalLink.href = BASE_PATH;
        }

        if (!props || props.length === 0) {
            const isEn = I18n.currentLang === 'en';
            container.innerHTML = `
                <div class="col-span-full text-center py-8 text-xs text-ink-soft dark:text-gray-300 bg-[#faf9f6] dark:bg-[#243047] rounded-2xl border border-line p-6">
                    <p class="font-semibold text-ink dark:text-white mb-1">${isEn ? 'No accommodations found in the database.' : 'Aucun hébergement trouvé dans la base.'}</p>
                    <p>${isEn ? 'Import the <code>database/install.sql</code> file to initialize your properties.' : 'Importez le fichier <code>database/install.sql</code> pour charger vos logements.'}</p>
                </div>
            `;
        } else {
            props.forEach((p, index) => {
                const card = document.createElement('div');
                card.className = 'card-interactive cascade-item cursor-pointer flex items-center justify-between p-4 rounded-2xl group';
                card.style.animationDelay = `${Math.min(index * 45, 500)}ms`;
                // Navigation directe pour charger le manifeste PWA propre à ce logement
                card.onclick = () => {
                    window.location.href = BASE_PATH + encodeURIComponent(p.slug);
                };
                
                const count = parseInt(p.videos_count || p.tutorials_count || 0, 10);
                const isEn = I18n.currentLang === 'en';
                const subtitleText = count > 0 
                    ? (isEn ? `Information & ${count} videos` : `Informations & ${count} vidéos`) 
                    : (isEn ? `Welcome Guide (FR / EN)` : `Guide de bienvenue (FR / EN)`);

                card.innerHTML = `
                    <div class="flex items-center min-w-0 pr-3">
                        <div class="w-10 h-10 rounded-xl bg-[#f3f3ec] dark:bg-[#1e2739] flex items-center justify-center text-lg mr-3 text-ink dark:text-gold group-hover:bg-gold group-hover:text-white transition flex-shrink-0">
                            🏡
                        </div>
                        <div class="min-w-0">
                            <h3 class="text-sm font-bold text-ink dark:text-white group-hover:text-gold transition truncate">
                                ${Utils.escapeHtml(p.name)}
                            </h3>
                            <p class="text-[11px] text-ink-faint dark:text-gray-400 truncate">${subtitleText}</p>
                        </div>
                    </div>
                    <svg class="w-4 h-4 text-ink-faint group-hover:text-gold transition flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg>
                `;
                container.appendChild(card);
            });
        }

        document.getElementById('view-list').classList.remove('hidden');
        ScrollManager.resetToTop();
        ScrollManager.updatePageScrollState();
    }
};

// -----------------------------------------------------------------------------
// 9. RECHERCHE RAPIDE DE VIDÉOS
// -----------------------------------------------------------------------------
export const VideoSearch = {
    _debounceTimer: null,

    filter() {
        const inputEl = document.getElementById('video-search');
        const raw = inputEl ? inputEl.value : '';
        const query = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const cards = document.querySelectorAll('.video-card');
        let visibleCount = 0;

        cards.forEach(card => {
            const title = card.getAttribute('data-title') || '';
            if (title.includes(query)) {
                card.classList.remove('hidden');
                visibleCount++;
            } else {
                card.classList.add('hidden');
            }
        });

        document.getElementById('no-video-found').classList.toggle('hidden', visibleCount > 0);
        ScrollManager.updatePageScrollState();

        if (this._debounceTimer) clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => {
            if (query.length > 0) {
                const template = I18n.t('a11y_search_results');
                Utils.announceA11y(template.replace('{count}', visibleCount));
            }
        }, 400);
    }
};



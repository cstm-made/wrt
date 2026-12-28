'use strict';

'require dom';
'require ui';

'require podman.constants as constant';
'require podman.rpc as podmanRPC';
'require podman.utils as utils';
'require podman.ui as podmanUI';
'require podman.form as podmanForm';
'require podman.view as podmanView';
'require podman.form.container as PodmanFormContainer';
'require podman.model.Container as Container';

/**
 * Manage podman containers
 */
return podmanView.list.extend({
	sectionName: 'containers',

	title: _('Containers'),
	titleSingle: _('Container'),

	async load() {
		return podmanRPC.containers.list('all=true');
	},

	/**
	 * Update list section
	 */
	async updateSection() {
		this.section.selectKey = 'Id';
		this.section.createForm = PodmanFormContainer;
		this.section.handleRefreshCb = () => {
			this.checkInitScripts();
			this.checkDetails();
		};
		this.section.toolbarExtraButtons = [
			new podmanUI.ButtonNew(constant.ICON.START, {
				click: ui.createHandlerFn(this, 'handleStart'),
				tooltip: _('Start container'),
			}).render(),
			new podmanUI.ButtonNew(constant.ICON.STOP, {
				click: ui.createHandlerFn(this, 'handleStop'),
				tooltip: _('Stop container'),
			}).render(),
			new podmanUI.ButtonNew(constant.ICON.RESTART, {
				click: ui.createHandlerFn(this, 'handleRestart'),
				tooltip: _('Restart container'),
			}).render(),
			new podmanUI.ButtonNew(constant.ICON.PAUSE, {
				click: ui.createHandlerFn(this, 'handlePause'),
				tooltip: _('Pause container'),
			}).render(),
		];

		let o;

		o = this.section.option(podmanForm.field.DummyValue, 'Names', _('Name'));

		o = this.section.option(podmanForm.field.DummyValue, 'Id', _('ID'));
		o.cfgdatavalue = (container) => container.getDetailLink(utils.truncate(container.getID(), 10));
		o.width = '12%';

		o = this.section.option(podmanForm.field.DummyValue, 'Image', _('Image'));
		o.cfgdatavalue = (container) => container.getImageName();
		o.width = '19%';

		o = this.section.option(podmanForm.field.DummyValue, 'Tag', _('Tag'));
		o.cfgdatavalue = (container) => container.getImageTag();
		o.cfgformatter = (imageTag) => utils.truncate(imageTag, 10);
		o.cfgtt = (imageTag) => imageTag.length > 10 ? imageTag : '';
		o.width = '9%';

		o = this.section.option(podmanForm.field.DummyValue, 'Ports', _('Ports'));
		o.cfgvalue = () => E('span', { class: 'ports-cell' }, '...');
		o.width = '12%';

		o = this.section.option(podmanForm.field.DummyValue, 'Mounts', _('Mounts'));
		o.cfgvalue = () => E('span', { class: 'mounts-cell' }, '...');
		o.width = '14%';

		o = this.section.option(podmanForm.field.DummyValue, 'State', _('Status'));
		o.cfgdatavalue = (container) => container.getStateBadge();
		o.width = '8%';

		o = this.section.option(podmanForm.field.TimestampDummyValue, 'StartedAt', _('Started At'));
		o.width = '13%';

		o = this.section.option(podmanForm.field.DummyValue, 'InitScript', _('Boot'));
		o.cfgvalue = () => E('span', { class: 'autostart-status autostart-' }, '...');
		o.width = '6%';
	},

	transformMap(map) {
		this.checkInitScripts(map);
		this.checkDetails(map);
		return map;
	},

	/**
	 * Fetch each container's mounts and port mappings via a single
	 * inspect per container (the list API returns neither) and fill the
	 * Mounts and Ports column placeholders. The host (router) path is
	 * the primary mounts text; the full mapping is the tooltip. Ports
	 * render as hostPort→containerPort.
	 */
	async checkDetails(renderedTable) {
		const data = this.map.data.data;

		for (const [key, container] of Object.entries(data)) {
			container.inspect().then((inspectData) => {
				const root = renderedTable || document;

				const mountsEl = root
					.querySelector(`tr[data-sid="${key}"] td[data-name="Mounts"] .mounts-cell`);
				if (mountsEl) dom.content(mountsEl, this.renderMountsCell(inspectData.Mounts || []));

				const portsEl = root
					.querySelector(`tr[data-sid="${key}"] td[data-name="Ports"] .ports-cell`);
				if (portsEl) dom.content(portsEl, this.renderPortsCell(inspectData));
			}).catch(() => {});
		}
	},

	renderPortsCell(inspectData) {
		const ports = Container.getSingleton(inspectData)
			.getPorts()
			.filter((port) => port.hostPort);

		if (ports.length === 0) {
			return '-';
		}

		return ports.map((port, i) => E('span', {}, [
			i > 0 ? E('br') : '',
			`${port.hostPort}→${port.port}`,
		]));
	},

	renderMountsCell(mounts) {
		if (!mounts || mounts.length === 0) {
			return '-';
		}

		return mounts.map((mount, i) => {
			const dest = mount.Destination || '-';
			const source = mount.Source || mount.Name || '-';
			const mode = mount.RW ? 'rw' : 'ro';
			const tooltip = `${source} → ${dest} (${mode}${mount.Type ? ', ' + mount.Type : ''})`;

			return E('span', {}, [
				i > 0 ? E('br') : '',
				new podmanUI.Tooltip(
					utils.truncate(source, 28),
					tooltip,
					{ class: 'tooltip' }
				).render(),
			]);
		});
	},

	async checkInitScripts(renderedTable) {
		const data = this.map.data.data;

		for (const [key, container] of Object.entries(data)) {
			const iconEl = (renderedTable || document)
				.querySelector(`tr[data-sid="${key}"] td[data-name="InitScript"] .autostart-status`);

			container.checkInitScript().then((initScriptStatus) => {
				let initScriptIcon = container.getAutoStartStatusIcon(initScriptStatus);

				if (initScriptStatus === 'missing') {
					initScriptIcon = new podmanUI.Tooltip(
						initScriptIcon,
						_('Start script missing\n\nClick to generate'),
						{
							class: 'border-0',
							click: ui.createHandlerFn(this, 'handleGenerateInitScript')
						}
					).render();
				} else if (initScriptStatus === 'disabled') {
					initScriptIcon = new podmanUI.Tooltip(
						initScriptIcon,
						_('Start script disabled\n\nClick to enable'),
						{
							class: 'border-0',
							click: ui.createHandlerFn(this, 'handleToggleInitScript')
						}
					).render();
				} else if (initScriptStatus === 'enabled') {
					initScriptIcon = new podmanUI.Tooltip(
						initScriptIcon,
						_('Start on boot\n\nClick to disable'),
						{
							class: 'border-0',
							click: ui.createHandlerFn(this, 'handleToggleInitScript')
						}
					).render();
				}

				if (iconEl) iconEl.replaceWith(initScriptIcon);
			}).catch(() => {});
		}
	},

	async handleGenerateInitScript(event) {
		const clickedIcon = event.target;
		const recordRow = dom.parent(clickedIcon, 'tr');
		const container = this.map.data.data[recordRow.getAttribute('data-sid')];

		await container.generateInitScript();
		await container.enableInitScript();

		this.section.handleRefresh();
	},

	async handleToggleInitScript(event) {
		const clickedIcon = event.target;
		const recordRow = dom.parent(clickedIcon, 'tr');
		const container = this.map.data.data[recordRow.getAttribute('data-sid')];

		const status = await container.checkInitScript();

		if (status === 'enabled') {
			await container.disableInitScript();
		} else if (status === 'disabled') {
			await container.enableInitScript();
		} else {
			return;
		}

		this.section.handleRefresh();
	},

	handleStart() {
		return this.updateContainersStatus(
			(container) => container.isPaused() ? container.unpause() : container.start(),
			_('Start container')
		);
	},

	handleStop() {
		return this.updateContainersStatus((container) => container.stop(), _('Stop container'));
	},

	handleRestart() {
		return this.updateContainersStatus((container) => container.restart(), _('Restart container'));
	},

	handlePause() {
		return this.updateContainersStatus((container) => container.pause(), _('Pause container'));
	},

	async updateContainersStatus(statusFunction, textLoad) {
		const section = this.getSection();
		const selected = section.getSelectedData();
		if (selected.length === 0) {
			return section.showNoneSelectedWarning();
		}

		for (const [i, container] of selected.entries()) {
			this.loading(_('%s: %d/%d').format(textLoad, i + 1, selected.length));
			await statusFunction(container);
		}

		ui.hideModal();
		section.handleRefresh();
	},
});

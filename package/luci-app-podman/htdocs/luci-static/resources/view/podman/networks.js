'use strict';

'require network';
'require ui';

'require podman.rpc as podmanRPC';
'require podman.ui as podmanUI';
'require podman.view as podmanView';
'require podman.form as podmanForm';
'require podman.form.network as PodmanFormNetwork';

/**
 * Manage podman networks
 */
return podmanView.list.extend({
	sectionName: 'networks',

	title: _('Networks'),
	titleSingle: _('Network'),

	async load() {
		return podmanRPC.networks.list();
	},

	/**
	 * Update list section
	 */
	async updateSection() {
		this.section.selectKey = 'ID';
		this.section.createForm = PodmanFormNetwork;
		this.section.handleRemove = async () => this.removeNetworks();

		let o;

		o = this.section.option(podmanForm.field.LinkDummyValue, 'name', _('Name'));
		o.click = (_value, net) => this.section.handleInspect(net);

		o = this.section.option(podmanForm.field.DummyValue, 'driver', _('Driver'));
		o.width = '10%';

		const ipPairCell = (getV4, getV6) => (net) => E('div', {}, [
			E('span', {}, getV4(net) || '-'),
			E('br'),
			E('span', {}, getV6(net) || '-'),
		]);

		o = this.section.option(podmanForm.field.DummyValue, 'Subnet', _('Subnet'));
		o.cfgdatavalue = ipPairCell(n => n.getSubnetIP4(), n => n.getSubnetIP6());
		o.width = '20%';

		o = this.section.option(podmanForm.field.DummyValue, 'Gateway', _('Gateway'));
		o.cfgdatavalue = ipPairCell(n => n.getGatewayIP4(), n => n.getGatewayIP6());
		o.width = '20%';

		o = this.section.option(podmanForm.field.DateDummyValue, 'created', _('Created'));
		o.width = '20%';

		await network.flushCache();
	},

	async removeNetworks() {
		const selected = this.section.getSelectedData();
		if (selected.length === 0) {
			return this.section.showNoneSelectedWarning();
		}

		this.confirm([
			E('p', {}, _('Are you sure to delete the records?')),
		], async () => {
			for (const [i, item] of selected.entries()) {
				this.loading(_('Deleting records: %s/%s').format(i + 1, selected.length));

				await item.remove();
			}

			ui.hideModal();
			this.section.handleRefresh();
		});
	},
});


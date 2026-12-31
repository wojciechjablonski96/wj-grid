import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, wjGridRemoteTree } from '@wojciechjablonski/grid-angular';

import { FileEntry, FileServer } from '../data/file-server';

@Component({
  selector: 'example-server-tree',
  imports: [WjGrid],
  templateUrl: './server-tree.html',
  styleUrl: './server-tree.scss',
})
export class ServerTree {
  protected readonly server = new FileServer();
  protected readonly files = wjGridRemoteTree<FileEntry>({
    maxSortKeys: 1,
    conditionsWithValues: true,
    pageSize: 20,
    load: (request, abortSignal) => this.server.readFolder(request, abortSignal),
    childCount: (file) => file.entryCount,
    matches: (file) => file.isMatch,
  });
  protected readonly columns: readonly WjGridColumn<FileEntry>[] = [
    { id: 'pick', header: 'Select', rowSelector: true },
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      sortable: true,
      filterable: true,
      minWidth: 11,
    },
    { id: 'size', header: 'Size, kB', field: 'size', type: 'number', sortable: true, minWidth: 7 },
  ];
  protected readonly fileId = (file: FileEntry): string => file.id;
  protected readonly folderOf = (file: FileEntry): string | null => file.folderId;

  /** The ids of what is ticked. That of a folder stands for all that is in it. */
  protected readonly selected = signal<readonly unknown[]>([]);
}

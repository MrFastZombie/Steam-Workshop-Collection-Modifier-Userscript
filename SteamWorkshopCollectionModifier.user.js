// ==UserScript==
// @name        Steam Workshop Collection Modifier
// @namespace   Violentmonkey Scripts
// @icon        https://www.google.com/s2/favicons?sz=64&domain=steampowered.com
// @version     1.1.0
//
// @match       https://steamcommunity.com/sharedfiles/managecollection/?id=*
// @grant       none
//
// @author      MrFastZombie
// @description Adds buttons to the Workshop Collection edit page to add/remove/replace items in bulk.
// @require     https://cdn.jsdelivr.net/npm/sweetalert2@11
// ==/UserScript==

var SubscribedItems;
var SortableItems;
var controls;
var addAllButton;
var replaceButton ;
var addButton;
var removeButton;
var retryButton;
var copyFAddIdsButton;
var copyFRemIdsButton;
var copyRemIdsButton;
var copyUnreachableIdsButton;

var sessionID;
var controlBox;
var newDiv;
const regex = /(?<=https:\/\/steamcommunity\.com\/sharedfiles\/managecollection\/\?id=)\d*/;
var collectionID = '';

var input;
var sortableIDs = [];
var failedAdditions = [];
var failedRemovals = [];
var removedIDs = [];
var unreachableIDs = [];
var lastFailedAdditions = [];

// ------------------------------------------------------------------------FUNCTIONS------------------------------------------------------------------------
//#region Functions
function isAdded(id) { //Used to check if a mod is already added to the collection.
  if(sortableIDs.includes(id)) return true;
  return false;
}
function removeFromArray(arr, value) { //Helper function: Remove an ID from an array.
  if(arr.includes(value)) {
    return arr.filter(a => a !== value);
  }
  return arr;
}

function validateIDs(input) {
  var inputArr = input.replaceAll(" ", "").replaceAll(";",",").split(",");
  var count = 0
  for(const id of inputArr) {
    if(sortableIDs.includes(id)) {
      count++;
    } else {
      console.log(id+' is not in the list!');
    }
  }
  console.log(`Input list had ${inputArr.length} items. ${count} of those items were found.`);
}

async function getString(title, text, defaultText) {
  if(typeof(Swal) != 'undefined') {
    var response = await Swal.fire({
      title: title,
      text: text,
      input: 'text',
      background: '#16202d',
      color: '#52c0f4',
      confirmButtonColor: '#52c0f4',
      draggable: true
    });
    return response.value;
  } else {
    return window.prompt(text, defaultText);
  }
}

async function toastNotif(title) {
  if(typeof(Swal) != 'undefined') {
    Swal.fire({
      title: title,
      toast: true,
      position: 'top-end',
      background: '#16202d',
      color: '#52c0f4',
      timerProgressBar: true,
      showConfirmButton: false,
      timer: 5000
    });
  }
}

function isUnreachable(id) {
  var formData = new FormData();
  formData.append('format', 'json');
  formData.append('publishedfileids[0]', id);
  formData.append('itemcount', '1');
  $J.ajax({ //Using the page's JQuery here.
    type: 'POST',
    url: 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/',
    data: formData,
    async: false,
    processData: false,
    contentType: false,
    success: function(transport) {
        if(transport.response.publishedfiledetails[0].result == '9') {//Can't find the meaning of the result numbers, but 9 seems to be the return regardless of whether an item is removed, unlisted, or hidden.
          if(failedAdditions.includes(id)) failedAdditions = removeFromArray(failedAdditions, id);
          if(unreachableIDs.includes(id) == false) unreachableIDs.push(id);
          updateDiv();
        }
    }
  });
}

function retry() {
  for(const id of failedAdditions) {
    addByID(id);
    isUnreachable(id);
  }
  for(const id of failedRemovals) {
    removeByID(id);
  }
  lastFailedAdditions = failedAdditions;
}

function updateDiv() {
  var buttonDiv = document.createElement('div');
  buttonDiv.style['display'] = 'flex';
  buttonDiv.style['gap'] = '4px';
  buttonDiv.style['margin-top'] = '3px';
  
  newDiv.innerHTML = '';
  var str = '';
  if(failedAdditions.length > 0) {
    str = str + `${failedAdditions.length} failed to add`;
    buttonDiv.append(copyFAddIdsButton);
  }
  if(failedRemovals.length > 0) {
    if(str.length > 0) str = str + ', ';
    str = str + `${failedRemovals.length} failed to remove`;
    buttonDiv.append(copyFRemIdsButton);
  }
  if(removedIDs.length > 0) {
    if(str.length > 0) str = str + ', ';
    str =  str + `${removedIDs.length} removed`;
    buttonDiv.append(copyRemIdsButton);
  }
  if(unreachableIDs.length > 0) {
    if(str.length > 0) str = str + ', ';
    str =  str + `${unreachableIDs.length} are either hidden, deleted, or unlisted`;
    buttonDiv.append(copyUnreachableIdsButton);
  }
  if(failedAdditions.length > 0 || failedRemovals.length > 0) { //TODO: Possibly add automatic rebuild of sortables list when collection is public, or find a way to use the session ID to get the collection details. Seems like https://steamcommunity.com/sharedfiles/ajaxgetmycollections would work
    if(failedAdditions.length > 0 && lastFailedAdditions == failedAdditions) str = str + '. If retry doesn\'t work, the collection page may have desynced. Save the failed IDs and refresh the page!'
    buttonDiv.append(retryButton); 
  }

  str = str + '.';
  newDiv.textContent = str;
  newDiv.append(buttonDiv);
}

function removeByID(id) { //Remove a mod by its ID.
  //RemoveChildFromCollection(id);

  if(isAdded(id) == false) return;
  
  var elemID = "sharedfile_" + id; //Borrowed code from VALVe again.
	var options = {
		method: 'post',
		postBody: `id=${collectionID}&sessionid=` + sessionID + '&childid=' + id + '&ajax=true',
    async: false,
		onSuccess: function(transport)
		{
			var json = transport.responseText.evalJSON();
			switch ( json['success'] )
			{
				case 1:
					$( elemID ).remove();
					var listItems = [ "choice_MyItems_" + id, "choice_MyFavoriteItems_" + id, "choice_MySubscribedItems_" + id ];
					for ( var i = 0; i < listItems.length; ++i )
					{
						var listElem = $( listItems[i] );
						if ( listElem )
						{
							listElem.removeClassName( "inCollection" );
						}
					}

          //console.log("removed "+id);
          if(removedIDs.includes(id) == false) removedIDs.push(id);

          if(isAdded(id)) {
            sortableIDs = removeFromArray(sortableIDs, id);
            //console.log("New sortableIDs: " + sortableIDs.join(','));
          }

          if(failedRemovals.includes(id)) failedRemovals = removeFromArray(failedRemovals, id);
          updateDiv();
					break;
				default:
          console.log("Steam API Error while removing " + id + ": " + json['success']);
					//alert( "Failure code: " + json['success'] );
					break;
			}
		}
	};
	new Ajax.Request(
		'https://steamcommunity.com/sharedfiles/removechild',
		options
	);
}

function addByID(id) {
  var options = {
    method: 'post',
		postBody: `id=${collectionID}&sessionid=` + sessionID + '&childid=' + id + '&ajax=true',
    async: false,
    onSuccess: function(transport) {
      var json = transport.responseText.evalJSON();
      switch ( json['success'] ) {
        case 1: 
          var elContainer = $J( json['fileType'] == 2 ? '#sortable_child_collections' : '#sortable_items' );
          elContainer.append( json['html'] );

          if ( json['fileType'] == 2 )
          {
            Sortable.create( 'sortable_child_collections', { tag: 'div', overlap: 'horizontal', constraint: false, onUpdate: OnChildCollectionsReorder } );
          }
          else
          {
            Sortable.create( 'sortable_items', { tag: 'div', overlap: 'horizontal',	constraint: false, onUpdate: OnChildItemsReorder } );
          }

          var listItems = [ "choice_MyItems_" + id, "choice_MyFavoriteItems_" + id, "choice_MySubscribedItems_" + id ];
          for ( var i = 0; i < listItems.length; ++i )
          {
            var listElem = $( listItems[i] );
            if ( listElem )
            {
              listElem.addClassName( "inCollection" );
            }
          }
          if(isAdded(id) == false) sortableIDs.push(id);
          if(failedAdditions.includes(id)) failedAdditions = removeFromArray(failedAdditions, id);
          removedIDs = removeFromArray(removedIDs, id);
          updateDiv();
          break;
        default:
          if(failedAdditions.includes(id) == false && unreachableIDs.includes(id) == false) failedAdditions.push(id);
          updateDiv();
          console.log('Couldn\'t add '+id+' due to error code '+json['success']);
          break;
      }
    }
  };
  new Ajax.Request(
    'https://steamcommunity.com/sharedfiles/addchild',
    options
  );
  
  //TODO: Try switching back to this version and see if it's somehow more reliable. Also, turn async back on.
  /*$J.post('https://steamcommunity.com/sharedfiles/addchild', {id: collectionID, childid: id, sessionid: sessionID})
    .done(function( result ) {
      if(result.success = 1 ) { //borrowing a bunch of code from VALVe here.
        var elContainer = $J( result.fileType == 2 ? '#sortable_child_collections' : '#sortable_items' );
        elContainer.append( result.html );

        if ( result.fileType == 2 )
		    {
			    Sortable.create( 'sortable_child_collections', { tag: 'div', overlap: 'horizontal', constraint: false, onUpdate: OnChildCollectionsReorder } );
		    }
		    else
		    {
			    Sortable.create( 'sortable_items', { tag: 'div', overlap: 'horizontal',	constraint: false, onUpdate: OnChildItemsReorder } );
		    }

        var listItems = [ "choice_MyItems_" + id, "choice_MyFavoriteItems_" + id, "choice_MySubscribedItems_" + id ];
		    for ( var i = 0; i < listItems.length; ++i )
		    {
			    var listElem = $( listItems[i] );
			    if ( listElem )
			    {
				    listElem.addClassName( "inCollection" );
			    }
		    }
        if(isAdded(id) == false) sortableIDs.push(id);
        console.log('Failed additions: '+failedAdditions.join(', '));
        if(failedAdditions.includes(id)) failedAdditions = removeFromArray(failedAdditions, id);
        console.log('Failed additions: '+failedAdditions.join(', '));
        removedIDs = removeFromArray(removedIDs, id);
      } else {
        failedAdditions.push(id);
        console.log('Couldn\'t add '+id+'!');
      }
  });*/
}

async function addButtonFunc() {
  var inputText = await getString('Workshop IDs', 'Input comma or semi-colon seperated list of Workshop IDs.', '');
  //var inputText = window.prompt("Input comma seperated list of Workshop IDs.", "");
  input = inputText.replaceAll(" ", "").replaceAll(";",",").split(",");

  for(const id of input) {
    if(id != '') {
      if(isAdded(id) == false) {
        addByID(id);
      }
    }
  }
}

async function replaceButtonFunc() {
  var inputText = await getString('Workshop IDs', 'Input comma or semi-colon seperated list of Workshop IDs.', '');
  input = inputText.replaceAll(" ", "").replaceAll(";",",").split(",");
  removedIDs = [];

  for(const id of sortableIDs) { //Remove excluded IDs.
    if(input.includes(id) == false) {
      removeByID(id);
    }
  }

  for(const id of input) {
    if(id != '') {
      if(isAdded(id)) {
        //console.log('ID: '+id+' is added!');
      } else {
        addByID(id);
      }
    }
  }
}

async function removeButtonFunc() {
  var inputText = await getString('Workshop IDs', 'Input comma or semi-colon seperated list of Workshop IDs.', '');
  input = inputText.replaceAll(" ", "").split(";",",").split(",");

  for(const id of input) {
    if(id != '') {
      if(isAdded(id) == true) {
        removeByID(id);
      }
    }
  }
}

function copyToClipboard(arr) {
  if(arr == removedIDs) toastNotif('Removed IDs copied to clipboard.');
  if(arr == failedAdditions) toastNotif('Failed Addition IDs copied to clipboard.');
  if(arr == failedRemovals) toastNotif('Failed Removal IDs copied to clipboard.');
  if(arr == unreachableIDs) toastNotif('Unreachable Removal IDs copied to clipboard.');
  navigator.clipboard.writeText(arr.join(', '));
}
//#endregion
// ---------------------------------------------------------------------END OF FUNCTIONS---------------------------------------------------------------------

(function () {
  try {
    SubscribedItems = document.querySelector("#MySubscribedItems");
    SortableItems = document.querySelector('#sortable_items');
    controls = document.querySelector("#mainContents > div.manageCollectionItemsBody > div.collectionAddItemsSection > div.collectionChoiceSectionControls");
    controlBox = document.querySelector('#mainContents > div.manageCollectionItemsBody > div.collectionAddItemsSection');
    addAllButton = document.querySelector("#mainContents > div.manageCollectionItemsBody > div.collectionAddItemsSection > div.collectionChoiceSectionControls > div.btnv6_blue_blue_innerfade.btn_small_thin");
    replaceButton = addAllButton.cloneNode(true);
    addButton = addAllButton.cloneNode(true);
    removeButton = addAllButton.cloneNode(true);
    sessionID = g_sessionID;
    
    collectionID = regex.exec(window.location.href)[0];
    console.log('collectionID: '+collectionID);

    newDiv = document.createElement('div');
    newDiv.style['margin-top'] = '15px';

    retryButton = addAllButton.cloneNode(true);
    copyFAddIdsButton = addAllButton.cloneNode(true);
    copyFRemIdsButton = addAllButton.cloneNode(true);
    copyRemIdsButton = addAllButton.cloneNode(true);
    copyUnreachableIdsButton = addAllButton.cloneNode(true);

    // BUTTON MODIFICATION

    replaceButton.removeAttribute('onclick');
    replaceButton.textContent = 'List Replace';
    replaceButton.style['pointer-events'] = "none";
    replaceButton.style['background'] = "gray";
    replaceButton.style['padding-left'] = "3px";
    replaceButton.style['padding-right'] = "3px";

    addButton.removeAttribute('onclick');
    addButton.textContent = 'List Add';
    addButton.style['pointer-events'] = "none";
    addButton.style['background'] = "gray";
    addButton.style['padding-left'] = "3px";
    addButton.style['padding-right'] = "3px";

    removeButton.removeAttribute('onclick');
    removeButton.textContent = 'List Remove';
    removeButton.style['pointer-events'] = "none";
    removeButton.style['background'] = "gray";
    removeButton.style['padding-left'] = "3px";
    removeButton.style['padding-right'] = "3px";

    retryButton.removeAttribute('onclick');
    copyFAddIdsButton.removeAttribute('onclick');
    copyFRemIdsButton.removeAttribute('onclick');
    copyRemIdsButton.removeAttribute('onclick');
    copyUnreachableIdsButton.removeAttribute('onclick');
    retryButton.textContent = 'Retry';
    copyFAddIdsButton.textContent = 'Copy IDs (Failed Additions)';
    copyFRemIdsButton.textContent = 'Copy IDs (Failed Removals)';
    copyRemIdsButton.textContent = 'Copy IDs (Removed)';
    copyUnreachableIdsButton.textContent = 'Copy IDs (Unreachable)'
    retryButton.style['padding-left'] = '3px';
    copyFAddIdsButton.style['padding-left'] = '3px';
    copyFRemIdsButton.style['padding-left'] = '3px';
    copyRemIdsButton.style['padding-left'] = '3px';
    copyUnreachableIdsButton.style['padding-left'] = '3px';
    retryButton.style['padding-right'] = '3px';
    copyFAddIdsButton.style['padding-right'] = '3px';
    copyFRemIdsButton.style['padding-right'] = '3px';
    copyRemIdsButton.style['padding-right'] = '3px';
    copyUnreachableIdsButton.style['padding-right'] = '3px';

    // BUTTON FUNCTIONS

    replaceButton.addEventListener("click", replaceButtonFunc);
    addButton.addEventListener("click", addButtonFunc);
    removeButton.addEventListener("click", removeButtonFunc);
    retryButton.addEventListener("click", retry);
    copyFAddIdsButton.onclick = function(){ copyToClipboard(failedAdditions); };
    copyFRemIdsButton.onclick = function(){ copyToClipboard(failedRemovals); };
    copyRemIdsButton.onclick = function(){ copyToClipboard(removedIDs); };
    copyUnreachableIdsButton.onclick = function(){ copyToClipboard(unreachableIDs); }

    controls.append(replaceButton);
    controls.append(addButton);
    controls.append(removeButton);
    controlBox.append(newDiv);

    window.retry = retry; //So it can be called in console.
    window.updateDiv = updateDiv; //So it can be called in console.
    window.validateIDs = validateIDs; //For debug purposes.

    function onTimeout() { //Collect the list of added mods and enable the buttons when ready.
      var i = 0
      for(const element of SortableItems.childNodes) {
        if(element.dataset !== undefined) {
          sortableIDs.push(element.dataset.publishedfileid);
        }
      };
      replaceButton.style['pointer-events'] = "auto";
      replaceButton.style['background'] = "";
      addButton.style['pointer-events'] = "auto";
      addButton.style['background'] = "";
      removeButton.style['pointer-events'] = "auto";
      removeButton.style['background'] = "";
      //console.log("Sortable: "+sortableIDs.join(", "));
    }
    setTimeout(onTimeout, 500);
  } catch (error) {
    console.log(error);
  }
})();
